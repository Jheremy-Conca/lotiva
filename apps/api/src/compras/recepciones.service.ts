import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ESTADOS_ORDEN_RECIBIBLES,
  ETIQUETAS_ESTADOS_ORDEN_COMPRA,
  ETIQUETAS_ESTADOS_RECEPCION,
  NUMERO_RECEPCION_MAXIMO,
  ORDENES_COMPRA_POR_PAGINA,
  RECEPCIONES_POR_PAGINA,
  cantidadEnBase,
  compararCantidades,
  costoSalida,
  costoUnitarioBase,
  diaEnLima,
  formatearCantidad,
  normalizarCantidad,
  numeroOrdenCompra,
  numeroRecepcion,
  restarCantidades,
  sumarCantidades,
  totales,
  validarCantidadEnUnidad,
  type DatosRecepcion,
  type EstadoOrdenCompra,
  type EstadoRecepcion,
  type FiltroOrdenesPorRecibir,
  type FiltroRecepciones,
  type Moneda,
  type OrdenPorRecibir,
  type Recepcion,
  type RecepcionResumen,
  type RespuestaOrdenesPorRecibir,
  type RespuestaRecepciones,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { bloquearProductos, mover, obtenerLote } from '../inventario/stock.js';
import { siguienteNumero } from '../productos/numeracion.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');

/** Una recepción con mil líneas mueve mil lotes: necesita más que el tiempo normal. */
const TIEMPO_MAXIMO = 60_000;

const CAMPOS = {
  id: true,
  correlativo: true,
  estado: true,
  orden: { select: { id: true, correlativo: true } },
  proveedorId: true,
  proveedorTipoDocumento: true,
  proveedorNumeroDocumento: true,
  proveedorNombre: true,
  almacen: { select: { id: true, nombre: true } },
  fecha: true,
  factura: true,
  guia: true,
  moneda: true,
  tipoCambio: true,
  notas: true,
  costoTotal: true,
  creadaPor: { select: { id: true, nombre: true } },
  creadoEn: true,
  anuladaPor: { select: { id: true, nombre: true } },
  anuladaEn: true,
  motivoAnulacion: true,
  lineas: {
    select: {
      lineaOrdenId: true,
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      cantidad: true,
      precio: true,
      unidadProducto: true,
      cantidadBase: true,
      costoUnitario: true,
      costoTotal: true,
      loteId: true,
      lote: { select: { codigo: true, vencimiento: true } },
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.RecepcionSelect;

type Fila = Prisma.RecepcionGetPayload<{ select: typeof CAMPOS }>;

/** La recepción para la pantalla. Sin permiso de costos, los costos van en null. */
function aRecepcion(fila: Fila, verCostos: boolean): Recepcion {
  const costo = <T>(valor: T) => (verCostos ? valor : null);
  return {
    id: fila.id,
    numero: numeroRecepcion(fila.correlativo),
    estado: fila.estado as EstadoRecepcion,
    orden: { id: fila.orden.id, numero: numeroOrdenCompra(fila.orden.correlativo) },
    proveedor: {
      id: fila.proveedorId,
      tipoDocumento: fila.proveedorTipoDocumento,
      numeroDocumento: fila.proveedorNumeroDocumento,
      nombre: fila.proveedorNombre,
    },
    almacen: fila.almacen,
    fecha: dia(fila.fecha),
    factura: fila.factura,
    guia: fila.guia,
    moneda: fila.moneda as Moneda,
    tipoCambio: fila.tipoCambio ? texto(fila.tipoCambio) : null,
    notas: fila.notas,
    lineas: fila.lineas.map((linea) => ({
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidad: linea.unidad as Unidad,
      cantidad: texto(linea.cantidad),
      unidadProducto: linea.unidadProducto as Unidad,
      cantidadBase: texto(linea.cantidadBase),
      lote: linea.lote.codigo,
      vencimiento: linea.lote.vencimiento ? dia(linea.lote.vencimiento) : null,
      precio: costo(texto(linea.precio)),
      costoUnitario: costo(texto(linea.costoUnitario)),
      costoTotal: costo(linea.costoTotal.toFixed(2)),
    })),
    costoTotal: costo(fila.costoTotal.toFixed(2)),
    creadaPor: fila.creadaPor,
    creadaEn: fila.creadoEn.toISOString(),
    anulacion:
      fila.anuladaPor && fila.anuladaEn && fila.motivoAnulacion
        ? { por: fila.anuladaPor, en: fila.anuladaEn.toISOString(), motivo: fila.motivoAnulacion }
        : null,
  };
}

/** Cómo queda la recepción en la auditoría, en textos. */
function fotoAuditoria(recepcion: Recepcion, costoTotal: string) {
  return {
    numero: recepcion.numero,
    orden: recepcion.orden.numero,
    proveedor: `${recepcion.proveedor.numeroDocumento} ${recepcion.proveedor.nombre}`,
    almacen: recepcion.almacen.nombre,
    factura: recepcion.factura,
    guia: recepcion.guia,
    tipoCambio: recepcion.tipoCambio,
    lineas: recepcion.lineas
      .map(
        (l) =>
          `${l.codigo} ${l.descripcion}: ${formatearCantidad(l.cantidad)} ${l.unidad}, lote ${l.lote}` +
          (l.vencimiento ? ` (vence ${diaPeru(l.vencimiento)})` : ''),
      )
      .join('; '),
    costoTotal: `S/ ${formatearCantidad(costoTotal)}`,
  };
}

const CAMPOS_ORDEN = {
  id: true,
  correlativo: true,
  estado: true,
  proveedorId: true,
  proveedorTipoDocumento: true,
  proveedorNumeroDocumento: true,
  proveedorNombre: true,
  almacenId: true,
  almacen: { select: { id: true, nombre: true, activo: true } },
  moneda: true,
  tipoCambio: true,
  fecha: true,
  fechaEntrega: true,
  lineas: {
    select: {
      id: true,
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      unidadProducto: true,
      cantidad: true,
      precio: true,
      cantidadRecibida: true,
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.OrdenCompraSelect;

type FilaOrden = Prisma.OrdenCompraGetPayload<{ select: typeof CAMPOS_ORDEN }>;

/** Estado de la orden según lo recibido de cada línea. */
function estadoSegunRecibido(lineas: { cantidad: string; recibida: string }[]): EstadoOrdenCompra {
  if (lineas.every((l) => compararCantidades(l.recibida, '0') === 0)) return 'emitida';
  if (lineas.every((l) => compararCantidades(l.recibida, l.cantidad) >= 0)) return 'recibida';
  return 'recibida_parcial';
}

const recibible = (estado: string) =>
  (ESTADOS_ORDEN_RECIBIBLES as readonly string[]).includes(estado);

@Injectable()
export class RecepcionesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroRecepciones): Promise<RespuestaRecepciones> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    const where: Prisma.RecepcionWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado ? { estado: filtro.estado } : {}),
      ...(filtro.ordenId ? { ordenId: filtro.ordenId } : {}),
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.recepcion.count({ where }),
        tx.recepcion.findMany({
          where,
          select: {
            id: true,
            correlativo: true,
            estado: true,
            orden: { select: { id: true, correlativo: true } },
            proveedorId: true,
            proveedorNombre: true,
            almacen: { select: { id: true, nombre: true } },
            fecha: true,
            factura: true,
            guia: true,
            costoTotal: true,
          },
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * RECEPCIONES_POR_PAGINA,
          take: RECEPCIONES_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): RecepcionResumen => ({
          id: fila.id,
          numero: numeroRecepcion(fila.correlativo),
          estado: fila.estado as EstadoRecepcion,
          orden: { id: fila.orden.id, numero: numeroOrdenCompra(fila.orden.correlativo) },
          proveedor: { id: fila.proveedorId, nombre: fila.proveedorNombre },
          almacen: fila.almacen,
          fecha: dia(fila.fecha),
          factura: fila.factura,
          guia: fila.guia,
          costoTotal: verCostos ? fila.costoTotal.toFixed(2) : null,
        })),
        total,
        pagina: filtro.pagina,
        porPagina: RECEPCIONES_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Recepcion> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(contexto, async (tx) =>
      aRecepcion(await this.buscar(tx, id), verCostos),
    );
  }

  /** Órdenes emitidas con algo por recibir, sin precios. */
  async ordenesPorRecibir(
    sesion: SesionValidada,
    filtro: FiltroOrdenesPorRecibir,
  ): Promise<RespuestaOrdenesPorRecibir> {
    const contexto = contextoEmpresa(sesion);
    const condiciones: Prisma.OrdenCompraWhereInput[] = [
      { proveedorNombre: { contains: filtro.busqueda ?? '', mode: 'insensitive' } },
    ];
    const numero = filtro.busqueda ? /^(?:OC-?)?0*(\d{1,8})$/i.exec(filtro.busqueda) : null;
    if (numero?.[1]) condiciones.push({ correlativo: Number(numero[1]) });
    const where: Prisma.OrdenCompraWhereInput = {
      empresaId: contexto.empresaId,
      estado: { in: [...ESTADOS_ORDEN_RECIBIBLES] },
      OR: condiciones,
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.ordenCompra.count({ where }),
        tx.ordenCompra.findMany({
          where,
          select: {
            id: true,
            correlativo: true,
            estado: true,
            proveedorId: true,
            proveedorNombre: true,
            almacen: { select: { id: true, nombre: true } },
            moneda: true,
            fecha: true,
            fechaEntrega: true,
          },
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * ORDENES_COMPRA_POR_PAGINA,
          take: ORDENES_COMPRA_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila) => ({
          id: fila.id,
          numero: numeroOrdenCompra(fila.correlativo),
          estado: fila.estado as EstadoOrdenCompra,
          proveedor: { id: fila.proveedorId, nombre: fila.proveedorNombre },
          almacen: fila.almacen,
          moneda: fila.moneda as Moneda,
          fecha: dia(fila.fecha),
          fechaEntrega: fila.fechaEntrega ? dia(fila.fechaEntrega) : null,
        })),
        total,
        pagina: filtro.pagina,
        porPagina: ORDENES_COMPRA_POR_PAGINA,
      };
    });
  }

  /** Una orden para recibirla: líneas con lo pedido y lo ya recibido, sin precios. */
  async ordenPorRecibir(sesion: SesionValidada, id: string): Promise<OrdenPorRecibir> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const orden = await this.buscarOrden(tx, id);
      return {
        id: orden.id,
        numero: numeroOrdenCompra(orden.correlativo),
        estado: orden.estado as EstadoOrdenCompra,
        proveedor: { id: orden.proveedorId, nombre: orden.proveedorNombre },
        almacen: { id: orden.almacen.id, nombre: orden.almacen.nombre },
        moneda: orden.moneda as Moneda,
        tipoCambio: orden.tipoCambio ? texto(orden.tipoCambio) : null,
        fecha: dia(orden.fecha),
        fechaEntrega: orden.fechaEntrega ? dia(orden.fechaEntrega) : null,
        lineas: orden.lineas.map((linea) => ({
          id: linea.id,
          codigo: linea.codigo,
          descripcion: linea.descripcion,
          unidad: linea.unidad as Unidad,
          unidadProducto: linea.unidadProducto as Unidad,
          cantidad: texto(linea.cantidad),
          cantidadRecibida: texto(linea.cantidadRecibida),
        })),
      };
    });
  }

  /**
   * Registra lo que llegó de una orden: suma el stock de cada lote, recalcula el costo
   * promedio, deja el kardex y actualiza lo recibido de la orden. Todo o nada.
   * El mismo `idSolicitud` repetido devuelve la recepción ya registrada.
   */
  async crear(sesion: SesionValidada, datos: DatosRecepcion): Promise<Recepcion> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(
      contexto,
      async (tx) => {
        const repetida = await this.porSolicitud(tx, datos.idSolicitud);
        if (repetida) return aRecepcion(repetida, verCostos);

        await this.buscarOrden(tx, datos.ordenId);
        await tx.$queryRaw`SELECT 1 FROM lotiva.ordenes_compra WHERE id = ${datos.ordenId}::uuid FOR UPDATE`;
        // Con la orden bloqueada, un envío repetido que llegó a la vez ya terminó.
        const mientras = await this.porSolicitud(tx, datos.idSolicitud);
        if (mientras) return aRecepcion(mientras, verCostos);
        const orden = await this.buscarOrden(tx, datos.ordenId);

        if (!recibible(orden.estado)) {
          throw new ConflictException(
            `Solo se reciben órdenes emitidas: esta orden está ${ETIQUETAS_ESTADOS_ORDEN_COMPRA[orden.estado as EstadoOrdenCompra].toLowerCase()}`,
          );
        }
        if (!orden.almacen.activo) {
          throw new BadRequestException(
            `El almacén ${orden.almacen.nombre} está desactivado: actívalo para recibir`,
          );
        }
        const moneda = orden.moneda as Moneda;
        const tipoCambio =
          moneda === 'USD'
            ? (datos.tipoCambio ?? (orden.tipoCambio ? texto(orden.tipoCambio) : null))
            : null;
        if (moneda === 'USD' && tipoCambio === null) {
          throw new BadRequestException('Escribe el tipo de cambio');
        }

        // 1. Revisa cada línea contra la orden y calcula cantidades y costos.
        const lineasOrden = new Map(orden.lineas.map((l) => [l.id, l]));
        const recibido = new Map(orden.lineas.map((l) => [l.id, texto(l.cantidadRecibida)]));
        const armadas = datos.lineas.map((linea, i) => {
          const fila = `Línea ${String(i + 1)}`;
          const deOrden = lineasOrden.get(linea.lineaOrdenId);
          if (!deOrden) {
            throw new BadRequestException(`${fila}: no es una línea de esta orden de compra`);
          }
          const unidad = deOrden.unidad as Unidad;
          const base = deOrden.unidadProducto as Unidad;
          const error = validarCantidadEnUnidad(linea.cantidad, unidad);
          if (error) throw new BadRequestException(`${fila}: ${error}`);

          const pedido = texto(deOrden.cantidad);
          const antes = texto(deOrden.cantidadRecibida);
          const nuevo = sumarCantidades(recibido.get(deOrden.id) ?? antes, linea.cantidad);
          if (compararCantidades(nuevo, pedido) > 0) {
            throw new BadRequestException(
              `${fila}: de ${deOrden.codigo} falta recibir ${formatearCantidad(restarCantidades(pedido, antes))} ${unidad}; ` +
                `no se puede recibir ${formatearCantidad(restarCantidades(nuevo, antes))} ${unidad}`,
            );
          }
          recibido.set(deOrden.id, nuevo);

          const cantidadBase = cantidadEnBase(linea.cantidad, unidad, base);
          if (cantidadBase === null) {
            throw new BadRequestException(
              `${fila}: ${formatearCantidad(linea.cantidad)} ${unidad} necesita más de 6 decimales en ${base}`,
            );
          }
          const precio = texto(deOrden.precio);
          const costoUnitario = costoUnitarioBase(precio, unidad, base, tipoCambio);
          return {
            fila,
            datos: linea,
            deOrden,
            unidad,
            base,
            precio,
            cantidadBase,
            costoUnitario,
            costoTotal: costoSalida(cantidadBase, costoUnitario),
          };
        });

        // 2. Bloquea los productos (en orden) antes de crear lotes o mover stock.
        const costos = await bloquearProductos(
          tx,
          contexto.empresaId,
          armadas.map((a) => a.deOrden.productoId),
        );

        // 3. Lotes: un código ya registrado debe traer el mismo vencimiento.
        const lotes: string[] = [];
        for (const armada of armadas) {
          const lote = await obtenerLote(
            tx,
            contexto.empresaId,
            armada.deOrden.productoId,
            armada.datos.lote,
            armada.datos.vencimiento,
          );
          if (lote.vencimiento !== armada.datos.vencimiento) {
            throw new BadRequestException(
              `${armada.fila}: el lote ${armada.datos.lote} de ${armada.deOrden.codigo} ya existe ` +
                (lote.vencimiento
                  ? `con vencimiento ${diaPeru(lote.vencimiento)}`
                  : 'sin vencimiento'),
            );
          }
          lotes.push(lote.id);
        }

        // 4. La recepción, sus líneas y los movimientos del kardex.
        const correlativo = await siguienteNumero(tx, contexto.empresaId, 'recepcion');
        if (correlativo > NUMERO_RECEPCION_MAXIMO) {
          throw new BadRequestException('Se acabaron los números de recepciones');
        }
        const costoTotal = totales(
          armadas.map((a) => a.costoTotal),
          '0',
        ).gravado;
        const { id } = await tx.recepcion.create({
          data: {
            empresaId: contexto.empresaId,
            correlativo,
            ordenId: orden.id,
            proveedorId: orden.proveedorId,
            proveedorTipoDocumento: orden.proveedorTipoDocumento,
            proveedorNumeroDocumento: orden.proveedorNumeroDocumento,
            proveedorNombre: orden.proveedorNombre,
            almacenId: orden.almacenId,
            fecha: fecha(diaEnLima(new Date())),
            factura: datos.factura,
            guia: datos.guia,
            moneda,
            tipoCambio,
            notas: datos.notas,
            costoTotal,
            idSolicitud: datos.idSolicitud,
            creadaPorId: contexto.usuarioId,
          },
          select: { id: true },
        });
        await tx.recepcionLinea.createMany({
          data: armadas.map((a, i) => ({
            empresaId: contexto.empresaId,
            recepcionId: id,
            orden: i,
            lineaOrdenId: a.deOrden.id,
            productoId: a.deOrden.productoId,
            codigo: a.deOrden.codigo,
            descripcion: a.deOrden.descripcion,
            unidad: a.unidad,
            cantidad: a.datos.cantidad,
            precio: a.precio,
            unidadProducto: a.base,
            cantidadBase: a.cantidadBase,
            costoUnitario: a.costoUnitario,
            costoTotal: a.costoTotal,
            loteId: lotes[i] ?? '',
          })),
        });
        for (const [i, armada] of armadas.entries()) {
          await mover(tx, contexto, costos, {
            tipo: 'ingreso_compra',
            efecto: 'ingreso',
            almacenId: orden.almacenId,
            productoId: armada.deOrden.productoId,
            loteId: lotes[i] ?? '',
            unidad: armada.base,
            cantidad: armada.cantidadBase,
            costoUnitario: armada.costoUnitario,
            recepcionId: id,
          });
        }

        await this.actualizarOrden(tx, contexto, orden, recibido);
        const recepcion = aRecepcion(await this.buscar(tx, id), true);
        await this.auditar(
          tx,
          contexto,
          id,
          'registrar_recepcion',
          null,
          fotoAuditoria(recepcion, costoTotal),
        );
        return verCostos ? recepcion : aRecepcion(await this.buscar(tx, id), false);
      },
      { tiempoMaximo: TIEMPO_MAXIMO },
    );
  }

  /**
   * Anula con motivo: retira del stock lo que ingresó, a su mismo costo, y descuenta lo
   * recibido de la orden. No se puede si parte del lote ya salió. No se deshace.
   */
  async anular(sesion: SesionValidada, id: string, motivo: string): Promise<Recepcion> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(
      contexto,
      async (tx) => {
        await this.buscar(tx, id);
        await tx.$queryRaw`SELECT 1 FROM lotiva.recepciones WHERE id = ${id}::uuid FOR UPDATE`;
        const actual = await this.buscar(tx, id);
        if (actual.estado === 'anulada') {
          throw new ConflictException('Esta recepción ya está anulada');
        }
        await tx.$queryRaw`SELECT 1 FROM lotiva.ordenes_compra WHERE id = ${actual.orden.id}::uuid FOR UPDATE`;
        const orden = await this.buscarOrden(tx, actual.orden.id);

        const costos = await bloquearProductos(
          tx,
          contexto.empresaId,
          actual.lineas.map((l) => l.productoId),
        );
        const recibido = new Map(orden.lineas.map((l) => [l.id, texto(l.cantidadRecibida)]));
        for (const linea of actual.lineas) {
          const cantidad = texto(linea.cantidadBase);
          const unidad = linea.unidadProducto as Unidad;
          await mover(tx, contexto, costos, {
            tipo: 'anulacion_compra',
            efecto: 'retiro_ingreso',
            almacenId: actual.almacen.id,
            productoId: linea.productoId,
            loteId: linea.loteId,
            unidad,
            cantidad: `-${cantidad}`,
            costoUnitario: texto(linea.costoUnitario),
            recepcionId: id,
            motivo,
            sinStock: (disponible) =>
              `Solo hay ${formatearCantidad(disponible)} ${unidad} del lote ${linea.lote.codigo} de ${linea.codigo} en ${actual.almacen.nombre}: no se puede anular esta recepción`,
          });
          const previo = recibido.get(linea.lineaOrdenId) ?? '0';
          recibido.set(linea.lineaOrdenId, restarCantidades(previo, texto(linea.cantidad)));
        }
        await this.actualizarOrden(tx, contexto, orden, recibido);

        await tx.recepcion.update({
          where: { id },
          data: {
            estado: 'anulada',
            anuladaPorId: contexto.usuarioId,
            anuladaEn: new Date(),
            motivoAnulacion: motivo,
          },
          select: { id: true },
        });
        await this.auditar(
          tx,
          contexto,
          id,
          'anular_recepcion',
          { estado: ETIQUETAS_ESTADOS_RECEPCION.registrada },
          { estado: ETIQUETAS_ESTADOS_RECEPCION.anulada, motivo },
        );
        return aRecepcion(await this.buscar(tx, id), verCostos);
      },
      { tiempoMaximo: TIEMPO_MAXIMO },
    );
  }

  /** Guarda lo recibido de cada línea y el estado que corresponde; audita si cambió. */
  private async actualizarOrden(
    tx: Transaccion,
    contexto: ContextoSesion,
    orden: FilaOrden,
    recibido: Map<string, string>,
  ): Promise<void> {
    for (const linea of orden.lineas) {
      const nuevo = recibido.get(linea.id) ?? '0';
      if (compararCantidades(nuevo, texto(linea.cantidadRecibida)) !== 0) {
        await tx.ordenCompraLinea.update({
          where: { id: linea.id },
          data: { cantidadRecibida: nuevo },
          select: { id: true },
        });
      }
    }
    const estado = estadoSegunRecibido(
      orden.lineas.map((l) => ({
        cantidad: texto(l.cantidad),
        recibida: recibido.get(l.id) ?? '0',
      })),
    );
    if (estado === orden.estado) return;
    await tx.ordenCompra.update({
      where: { id: orden.id },
      data: { estado },
      select: { id: true },
    });
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'orden_compra',
        entidadId: orden.id,
        accion: 'cambiar_estado_orden_compra',
        valorAnterior: {
          estado: ETIQUETAS_ESTADOS_ORDEN_COMPRA[orden.estado as EstadoOrdenCompra],
        },
        valorNuevo: { estado: ETIQUETAS_ESTADOS_ORDEN_COMPRA[estado] },
      },
      select: { id: true },
    });
  }

  /** Número de recepción u orden, proveedor, factura o guía. */
  private busqueda(busqueda: string): Prisma.RecepcionWhereInput[] {
    const mayusculas = busqueda.toUpperCase();
    const condiciones: Prisma.RecepcionWhereInput[] = [
      { proveedorNombre: { contains: busqueda, mode: 'insensitive' } },
      { factura: { contains: mayusculas } },
      { guia: { contains: mayusculas } },
    ];
    const recepcion = /^(?:RC-?)?0*(\d{1,8})$/i.exec(busqueda.trim());
    if (recepcion?.[1]) condiciones.push({ correlativo: Number(recepcion[1]) });
    const orden = /^OC-?0*(\d{1,8})$/i.exec(busqueda.trim());
    if (orden?.[1]) condiciones.push({ orden: { correlativo: Number(orden[1]) } });
    return condiciones;
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'registrar_recepcion' | 'anular_recepcion',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'recepcion',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.recepcion.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Fila> {
    const fila = await tx.recepcion.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Esa recepción no existe en esta empresa');
    return fila;
  }

  private async buscarOrden(tx: Transaccion, id: string): Promise<FilaOrden> {
    const fila = await tx.ordenCompra.findUnique({ where: { id }, select: CAMPOS_ORDEN });
    if (!fila) throw new NotFoundException('Esa orden de compra no existe en esta empresa');
    return fila;
  }
}
