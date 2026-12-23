import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CONFIGURACION_PROFORMAS_INICIAL,
  ESTADOS_ANULABLES_ORDEN_COMPRA,
  ESTADOS_EDITABLES_ORDEN_COMPRA,
  ETIQUETAS_ESTADOS_ORDEN_COMPRA,
  NUMERO_ORDEN_COMPRA_MAXIMO,
  ORDENES_COMPRA_POR_PAGINA,
  compatibles,
  diaEnLima,
  formatearCantidad,
  formatearMonto,
  importeLinea,
  normalizarCantidad,
  numeroOrdenCompra,
  totales,
  validarCantidadEnUnidad,
  type DatosOrdenCompra,
  type EstadoOrdenCompra,
  type FiltroOrdenesCompra,
  type Moneda,
  type OrdenCompra,
  type OrdenCompraResumen,
  type RespuestaOrdenesCompra,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import type { Prisma } from '../generated/prisma/client.js';
import { siguienteNumero } from '../productos/numeracion.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
/** Importe con sus 2 decimales. */
const importe = (valor: Prisma.Decimal) => valor.toFixed(2);
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);

const CAMPOS = {
  id: true,
  correlativo: true,
  estado: true,
  proveedorId: true,
  proveedorTipoDocumento: true,
  proveedorNumeroDocumento: true,
  proveedorNombre: true,
  almacen: { select: { id: true, nombre: true } },
  moneda: true,
  tipoCambio: true,
  fecha: true,
  fechaEntrega: true,
  condicionPago: true,
  notas: true,
  tasaIgv: true,
  gravado: true,
  igv: true,
  total: true,
  creadaPor: { select: { id: true, nombre: true } },
  emitidaPor: { select: { id: true, nombre: true } },
  emitidaEn: true,
  anuladaPor: { select: { id: true, nombre: true } },
  anuladaEn: true,
  motivoAnulacion: true,
  actualizadoEn: true,
  lineas: {
    select: {
      id: true,
      productoId: true,
      codigo: true,
      descripcion: true,
      unidadProducto: true,
      unidad: true,
      cantidad: true,
      precio: true,
      importe: true,
      cantidadRecibida: true,
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.OrdenCompraSelect;

type Fila = Prisma.OrdenCompraGetPayload<{ select: typeof CAMPOS }>;

function aOrden(fila: Fila): OrdenCompra {
  return {
    id: fila.id,
    numero: numeroOrdenCompra(fila.correlativo),
    estado: fila.estado as EstadoOrdenCompra,
    proveedor: {
      id: fila.proveedorId,
      tipoDocumento: fila.proveedorTipoDocumento,
      numeroDocumento: fila.proveedorNumeroDocumento,
      nombre: fila.proveedorNombre,
    },
    almacen: fila.almacen,
    moneda: fila.moneda as Moneda,
    tipoCambio: fila.tipoCambio ? texto(fila.tipoCambio) : null,
    fecha: dia(fila.fecha),
    fechaEntrega: fila.fechaEntrega ? dia(fila.fechaEntrega) : null,
    condicionPago: fila.condicionPago,
    notas: fila.notas,
    tasaIgv: texto(fila.tasaIgv),
    lineas: fila.lineas.map((linea) => ({
      id: linea.id,
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidadProducto: linea.unidadProducto as Unidad,
      unidad: linea.unidad as Unidad,
      cantidad: texto(linea.cantidad),
      precio: texto(linea.precio),
      importe: importe(linea.importe),
      cantidadRecibida: texto(linea.cantidadRecibida),
    })),
    gravado: importe(fila.gravado),
    igv: importe(fila.igv),
    total: importe(fila.total),
    creadaPor: fila.creadaPor,
    emision:
      fila.emitidaPor && fila.emitidaEn
        ? { por: fila.emitidaPor, en: fila.emitidaEn.toISOString() }
        : null,
    anulacion:
      fila.anuladaPor && fila.anuladaEn && fila.motivoAnulacion
        ? { por: fila.anuladaPor, en: fila.anuladaEn.toISOString(), motivo: fila.motivoAnulacion }
        : null,
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}

/** Cómo queda la orden en la auditoría, en textos. */
function fotoAuditoria(orden: OrdenCompra) {
  return {
    numero: orden.numero,
    estado: ETIQUETAS_ESTADOS_ORDEN_COMPRA[orden.estado],
    proveedor: `${orden.proveedor.numeroDocumento} ${orden.proveedor.nombre}`,
    almacen: orden.almacen.nombre,
    moneda: orden.moneda,
    tipoCambio: orden.tipoCambio,
    fechaEntrega: orden.fechaEntrega,
    condicionPago: orden.condicionPago,
    notas: orden.notas,
    lineas: orden.lineas
      .map(
        (l) =>
          `${l.codigo} ${l.descripcion}: ${formatearCantidad(l.cantidad)} ${l.unidad} × ${l.precio}`,
      )
      .join('; '),
    total: formatearMonto(orden.total, orden.moneda),
  };
}

const SIN_EMISION = { estado: 'borrador', emitidaPorId: null, emitidaEn: null } as const;

interface Armado {
  proveedor: { id: string; tipoDocumento: string; numeroDocumento: string; nombre: string };
  lineas: {
    productoId: string;
    codigo: string;
    descripcion: string;
    unidadProducto: string;
    unidad: string;
    cantidad: string;
    precio: string;
    importe: string;
  }[];
  gravado: string;
  igv: string;
  total: string;
}

@Injectable()
export class OrdenesCompraService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** La tasa de IGV de la empresa (la misma que usan las proformas). */
  async configuracion(sesion: SesionValidada): Promise<{ tasaIgv: string }> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => ({
      tasaIgv: await this.tasaIgv(tx, contexto.empresaId),
    }));
  }

  async listar(
    sesion: SesionValidada,
    filtro: FiltroOrdenesCompra,
  ): Promise<RespuestaOrdenesCompra> {
    const contexto = contextoEmpresa(sesion);
    const where: Prisma.OrdenCompraWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado ? { estado: filtro.estado } : {}),
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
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
            total: true,
          },
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * ORDENES_COMPRA_POR_PAGINA,
          take: ORDENES_COMPRA_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): OrdenCompraResumen => ({
          id: fila.id,
          numero: numeroOrdenCompra(fila.correlativo),
          estado: fila.estado as EstadoOrdenCompra,
          proveedor: { id: fila.proveedorId, nombre: fila.proveedorNombre },
          almacen: fila.almacen,
          moneda: fila.moneda as Moneda,
          fecha: dia(fila.fecha),
          fechaEntrega: fila.fechaEntrega ? dia(fila.fechaEntrega) : null,
          total: importe(fila.total),
        })),
        total,
        pagina: filtro.pagina,
        porPagina: ORDENES_COMPRA_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<OrdenCompra> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aOrden(await this.buscar(tx, id)));
  }

  /** Crea un borrador con el siguiente número de la empresa. */
  async crear(sesion: SesionValidada, datos: DatosOrdenCompra): Promise<OrdenCompra> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const tasaIgv = await this.tasaIgv(tx, contexto.empresaId);
      const armado = await this.armar(tx, datos, tasaIgv);
      const correlativo = await siguienteNumero(tx, contexto.empresaId, 'orden_compra');
      if (correlativo > NUMERO_ORDEN_COMPRA_MAXIMO) {
        throw new BadRequestException('Se acabaron los números de órdenes de compra');
      }
      const { id } = await tx.ordenCompra.create({
        data: {
          empresaId: contexto.empresaId,
          correlativo,
          fecha: fecha(diaEnLima(new Date())),
          tasaIgv,
          creadaPorId: contexto.usuarioId,
          ...this.columnas(datos, armado),
        },
        select: { id: true },
      });
      await this.guardarLineas(tx, contexto, id, armado);
      const orden = aOrden(await this.buscar(tx, id));
      await this.auditar(tx, contexto, id, 'crear_orden_compra', null, fotoAuditoria(orden));
      return orden;
    });
  }

  /** Edita un borrador o una emitida; la emitida vuelve a borrador. */
  async editar(sesion: SesionValidada, id: string, datos: DatosOrdenCompra): Promise<OrdenCompra> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aOrden(await this.buscar(tx, id, true));
      if (!ESTADOS_EDITABLES_ORDEN_COMPRA.includes(actual.estado)) {
        throw new ConflictException(
          `Esta orden ya no se puede editar: está ${ETIQUETAS_ESTADOS_ORDEN_COMPRA[actual.estado].toLowerCase()}`,
        );
      }
      // Las líneas de recepciones (aunque estén anuladas) apuntan a las de la orden.
      if ((await tx.recepcion.count({ where: { ordenId: id } })) > 0) {
        throw new ConflictException('Esta orden ya tiene recepciones: no se puede editar');
      }
      const armado = await this.armar(tx, datos, actual.tasaIgv);
      await tx.ordenCompra.update({
        where: { id },
        data: {
          ...this.columnas(datos, armado),
          ...(actual.estado === 'borrador' ? {} : SIN_EMISION),
        },
        select: { id: true },
      });
      await tx.ordenCompraLinea.deleteMany({
        where: { empresaId: contexto.empresaId, ordenId: id },
      });
      await this.guardarLineas(tx, contexto, id, armado);
      const orden = aOrden(await this.buscar(tx, id));
      const [anterior, nuevo] = diferencias(fotoAuditoria(actual), fotoAuditoria(orden));
      if (Object.keys(nuevo).length > 0) {
        await this.auditar(tx, contexto, id, 'editar_orden_compra', anterior, nuevo);
      }
      return orden;
    });
  }

  /** Borrador → Emitida, solo sobre la versión que la persona vio. */
  async emitir(sesion: SesionValidada, id: string, version: string): Promise<OrdenCompra> {
    return this.cambiarEstado(sesion, id, (actual, contexto) => {
      if (actual.estado !== 'borrador') {
        throw new ConflictException(
          `Solo se emite un borrador: esta orden está ${ETIQUETAS_ESTADOS_ORDEN_COMPRA[actual.estado].toLowerCase()}`,
        );
      }
      if (new Date(version).getTime() !== new Date(actual.actualizadoEn).getTime()) {
        throw new ConflictException(
          'La orden cambió mientras la veías: vuelve a abrirla antes de emitirla',
        );
      }
      return { estado: 'emitida', emitidaPorId: contexto.usuarioId, emitidaEn: new Date() };
    });
  }

  /** Anula con motivo, si no se recibió nada. No se deshace. */
  async anular(sesion: SesionValidada, id: string, motivo: string): Promise<OrdenCompra> {
    return this.cambiarEstado(sesion, id, (actual, contexto) => {
      if (!ESTADOS_ANULABLES_ORDEN_COMPRA.includes(actual.estado)) {
        throw new ConflictException(
          actual.estado === 'anulada'
            ? 'Esta orden ya está anulada'
            : 'Esta orden ya tiene productos recibidos: no se puede anular',
        );
      }
      return {
        estado: 'anulada',
        anuladaPorId: contexto.usuarioId,
        anuladaEn: new Date(),
        motivoAnulacion: motivo,
      };
    });
  }

  private async tasaIgv(tx: Transaccion, empresaId: string): Promise<string> {
    const fila = await tx.configuracionProformas.findUnique({
      where: { empresaId },
      select: { tasaIgv: true },
    });
    return fila ? texto(fila.tasaIgv) : CONFIGURACION_PROFORMAS_INICIAL.tasaIgv;
  }

  /** Número ("OC-00000027" o "27"), nombre o documento del proveedor. */
  private busqueda(busqueda: string): Prisma.OrdenCompraWhereInput[] {
    const condiciones: Prisma.OrdenCompraWhereInput[] = [
      { proveedorNombre: { contains: busqueda, mode: 'insensitive' } },
      { proveedorNumeroDocumento: { contains: busqueda.toUpperCase() } },
    ];
    const numero = /^(?:OC-?)?0*(\d{1,8})$/i.exec(busqueda.trim());
    if (numero?.[1]) condiciones.push({ correlativo: Number(numero[1]) });
    return condiciones;
  }

  /** Revisa proveedor, almacén y productos de la empresa, copia sus datos y calcula totales. */
  private async armar(tx: Transaccion, datos: DatosOrdenCompra, tasaIgv: string): Promise<Armado> {
    const proveedor = await tx.proveedor.findUnique({
      where: { id: datos.proveedorId },
      select: { id: true, tipoDocumento: true, numeroDocumento: true, nombre: true, activo: true },
    });
    if (!proveedor) throw new BadRequestException('El proveedor elegido no existe en esta empresa');
    if (!proveedor.activo) {
      throw new BadRequestException(`El proveedor ${proveedor.nombre} está desactivado`);
    }
    const almacen = await tx.almacen.findUnique({
      where: { id: datos.almacenId },
      select: { nombre: true, activo: true },
    });
    if (!almacen) throw new BadRequestException('El almacén elegido no existe en esta empresa');
    if (!almacen.activo) {
      throw new BadRequestException(`El almacén ${almacen.nombre} está desactivado`);
    }

    const ids = [...new Set(datos.lineas.map((l) => l.productoId))];
    const productos = new Map(
      (
        await tx.producto.findMany({
          where: { id: { in: ids } },
          select: { id: true, codigo: true, nombre: true, unidadBase: true, activo: true },
        })
      ).map((p) => [p.id, p]),
    );
    const lineas = datos.lineas.map((linea, i) => {
      const producto = productos.get(linea.productoId);
      const fila = `Línea ${String(i + 1)}`;
      if (!producto)
        throw new BadRequestException(`${fila}: el producto no existe en esta empresa`);
      if (!producto.activo) {
        throw new BadRequestException(
          `${fila}: ${producto.codigo} ${producto.nombre} está desactivado`,
        );
      }
      const base = producto.unidadBase as Unidad;
      if (!compatibles(linea.unidad, base)) {
        throw new BadRequestException(
          `${fila}: ${producto.codigo} se maneja en ${base}; no se puede comprar en ${linea.unidad}`,
        );
      }
      const error = validarCantidadEnUnidad(linea.cantidad, linea.unidad);
      if (error) throw new BadRequestException(`${fila}: ${error}`);
      return {
        productoId: producto.id,
        codigo: producto.codigo,
        descripcion: producto.nombre,
        unidadProducto: base,
        unidad: linea.unidad,
        cantidad: linea.cantidad,
        precio: linea.precio,
        importe: importeLinea(linea.cantidad, linea.precio),
      };
    });
    const suma = totales(
      lineas.map((l) => l.importe),
      tasaIgv,
    );
    return {
      proveedor: {
        id: proveedor.id,
        tipoDocumento: proveedor.tipoDocumento,
        numeroDocumento: proveedor.numeroDocumento,
        nombre: proveedor.nombre,
      },
      lineas,
      ...suma,
    };
  }

  private columnas(datos: DatosOrdenCompra, armado: Armado) {
    return {
      proveedorId: armado.proveedor.id,
      proveedorTipoDocumento: armado.proveedor.tipoDocumento,
      proveedorNumeroDocumento: armado.proveedor.numeroDocumento,
      proveedorNombre: armado.proveedor.nombre,
      almacenId: datos.almacenId,
      moneda: datos.moneda,
      tipoCambio: datos.tipoCambio,
      fechaEntrega: datos.fechaEntrega ? fecha(datos.fechaEntrega) : null,
      condicionPago: datos.condicionPago,
      notas: datos.notas,
      gravado: armado.gravado,
      igv: armado.igv,
      total: armado.total,
    };
  }

  private async guardarLineas(
    tx: Transaccion,
    contexto: ContextoSesion,
    ordenId: string,
    armado: Armado,
  ): Promise<void> {
    await tx.ordenCompraLinea.createMany({
      data: armado.lineas.map((linea, orden) => ({
        empresaId: contexto.empresaId,
        ordenId,
        orden,
        ...linea,
      })),
    });
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'crear_orden_compra' | 'editar_orden_compra' | 'cambiar_estado_orden_compra',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'orden_compra',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  /** Cambia el estado con la fila bloqueada: dos personas a la vez no se pisan. */
  private async cambiarEstado(
    sesion: SesionValidada,
    id: string,
    cambio: (
      actual: OrdenCompra,
      contexto: ContextoSesion,
    ) => Omit<Prisma.OrdenCompraUncheckedUpdateInput, 'estado'> & { estado: EstadoOrdenCompra },
  ): Promise<OrdenCompra> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aOrden(await this.buscar(tx, id, true));
      const datos = cambio(actual, contexto);
      await tx.ordenCompra.update({ where: { id }, data: datos, select: { id: true } });
      const orden = aOrden(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        id,
        'cambiar_estado_orden_compra',
        { estado: ETIQUETAS_ESTADOS_ORDEN_COMPRA[actual.estado] },
        {
          estado: ETIQUETAS_ESTADOS_ORDEN_COMPRA[datos.estado],
          ...(orden.anulacion ? { motivo: orden.anulacion.motivo } : {}),
        },
      );
      return orden;
    });
  }

  /** Busca la orden en la empresa actual. Con `bloquear`, la reserva hasta terminar. */
  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<Fila> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.ordenes_compra WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.ordenCompra.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Esa orden de compra no existe en esta empresa');
    return fila;
  }
}
