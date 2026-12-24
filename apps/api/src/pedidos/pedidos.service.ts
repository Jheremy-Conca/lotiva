import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ETIQUETAS_ESTADOS_PEDIDO,
  NUMERO_PEDIDO_MAXIMO,
  PEDIDOS_POR_PAGINA,
  compararCantidades,
  diaEnLima,
  formatearCantidad,
  formatearMonto,
  normalizarCantidad,
  numeroDespacho,
  numeroPedido,
  numeroProforma,
  restarCantidades,
  sumarPorProducto,
  type DatosPedido,
  type EstadoDespacho,
  type EstadoPedido,
  type FiltroPedidos,
  type Moneda,
  type Pedido,
  type PedidoResumen,
  type RespuestaPedidos,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { disponibilidad } from '../inventario/reservas.js';
import { bloquearProductos } from '../inventario/stock.js';
import { siguienteNumero } from '../productos/numeracion.js';

const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');
const PERSONA = { select: { id: true, nombre: true } } as const;

/** La proforma pasa a pedido si ya se emitió y no está anulada. */
const ESTADOS_PROFORMA_CON_PEDIDO = ['emitida', 'enviada', 'aceptada'];

const CAMPOS = {
  id: true,
  correlativo: true,
  estado: true,
  proforma: { select: { id: true, serie: true, correlativo: true } },
  clienteId: true,
  clienteTipoDocumento: true,
  clienteNumeroDocumento: true,
  clienteNombre: true,
  clienteDireccion: true,
  vendedor: { select: { usuario: PERSONA } },
  almacen: PERSONA,
  almacenId: true,
  moneda: true,
  tipoCambio: true,
  tasaIgv: true,
  gravado: true,
  igv: true,
  total: true,
  nota: true,
  creadoPor: PERSONA,
  creadoEn: true,
  aprobadoPor: PERSONA,
  aprobadoEn: true,
  anuladoPor: PERSONA,
  anuladoEn: true,
  motivoAnulacion: true,
  lineas: {
    select: {
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      cantidad: true,
      precio: true,
      descuento: true,
      descuentoMonto: true,
      importe: true,
    },
    orderBy: { orden: 'asc' },
  },
  despachos: {
    select: {
      id: true,
      correlativo: true,
      estado: true,
      creadoPor: PERSONA,
      creadoEn: true,
      lineas: { select: { productoId: true, cantidad: true } },
    },
    orderBy: { correlativo: 'asc' },
  },
} as const satisfies Prisma.PedidoSelect;

type Fila = Prisma.PedidoGetPayload<{ select: typeof CAMPOS }>;

function aPedido(fila: Fila, disponibles?: Map<string, string>): Pedido {
  // Lo despachado y lo preparado de cada producto se reparten entre sus líneas, en orden.
  const porEstado = (estado: 'despachado' | 'preparado') =>
    sumarPorProducto(
      fila.despachos
        .filter((d) => d.estado === estado)
        .flatMap((d) =>
          d.lineas.map((l) => ({ productoId: l.productoId, cantidad: texto(l.cantidad) })),
        ),
    );
  const salido = porEstado('despachado');
  const preparadoTotal = porEstado('preparado');
  const tomar = (bolsa: Map<string, string>, productoId: string, cantidad: string) => {
    const queda = bolsa.get(productoId) ?? '0';
    const toca = compararCantidades(queda, cantidad) < 0 ? queda : cantidad;
    bolsa.set(productoId, restarCantidades(queda, toca));
    return toca;
  };
  const repartir = (productoId: string, cantidad: string) => {
    const despachado = tomar(salido, productoId, cantidad);
    const pendiente = restarCantidades(cantidad, despachado);
    return { despachado, pendiente, preparado: tomar(preparadoTotal, productoId, pendiente) };
  };
  return {
    id: fila.id,
    numero: numeroPedido(fila.correlativo),
    estado: fila.estado as EstadoPedido,
    proforma: {
      id: fila.proforma.id,
      numero: numeroProforma(fila.proforma.serie, fila.proforma.correlativo),
    },
    cliente: {
      id: fila.clienteId,
      tipoDocumento: fila.clienteTipoDocumento,
      numeroDocumento: fila.clienteNumeroDocumento,
      nombre: fila.clienteNombre,
      direccion: fila.clienteDireccion,
    },
    vendedor: fila.vendedor.usuario,
    almacen: fila.almacen,
    moneda: fila.moneda as Moneda,
    tipoCambio: fila.tipoCambio?.toFixed(3) ?? null,
    tasaIgv: texto(fila.tasaIgv),
    lineas: fila.lineas.map((l) => ({
      productoId: l.productoId,
      codigo: l.codigo,
      descripcion: l.descripcion,
      unidad: l.unidad as Unidad,
      cantidad: texto(l.cantidad),
      precio: l.precio.toFixed(4),
      descuento: texto(l.descuento),
      descuentoMonto: l.descuentoMonto.toFixed(2),
      importe: l.importe.toFixed(2),
      disponible: disponibles?.get(l.productoId) ?? null,
      ...repartir(l.productoId, texto(l.cantidad)),
    })),
    gravado: fila.gravado.toFixed(2),
    igv: fila.igv.toFixed(2),
    total: fila.total.toFixed(2),
    nota: fila.nota,
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
    aprobacion:
      fila.aprobadoPor && fila.aprobadoEn
        ? { por: fila.aprobadoPor, en: fila.aprobadoEn.toISOString() }
        : null,
    anulacion:
      fila.anuladoPor && fila.anuladoEn && fila.motivoAnulacion
        ? { por: fila.anuladoPor, en: fila.anuladoEn.toISOString(), motivo: fila.motivoAnulacion }
        : null,
    despachos: fila.despachos.map((d) => ({
      id: d.id,
      numero: numeroDespacho(d.correlativo),
      estado: d.estado as EstadoDespacho,
      creadoPor: d.creadoPor,
      creadoEn: d.creadoEn.toISOString(),
    })),
  };
}

/** Cómo queda el pedido en la auditoría, en textos. */
function fotoAuditoria(pedido: Pedido) {
  return {
    numero: pedido.numero,
    estado: ETIQUETAS_ESTADOS_PEDIDO[pedido.estado],
    proforma: pedido.proforma.numero,
    cliente: `${pedido.cliente.nombre} (${pedido.cliente.numeroDocumento})`,
    almacen: pedido.almacen.nombre,
    total: formatearMonto(pedido.total, pedido.moneda),
    lineas: pedido.lineas
      .map((l) => `${l.codigo} ${l.descripcion}: ${formatearCantidad(l.cantidad)} ${l.unidad}`)
      .join('; '),
    nota: pedido.nota,
  };
}

/**
 * Pedidos (paso 5a). Se crean desde una proforma emitida; al aprobarse reservan su stock en
 * el almacén; al anularse lo liberan. No se borran ni se editan.
 */
@Injectable()
export class PedidosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroPedidos): Promise<RespuestaPedidos> {
    const contexto = contextoEmpresa(sesion);
    const where: Prisma.PedidoWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado ? { estado: filtro.estado } : {}),
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.pedido.count({ where }),
        tx.pedido.findMany({
          where,
          select: {
            id: true,
            correlativo: true,
            estado: true,
            proforma: { select: { id: true, serie: true, correlativo: true } },
            clienteId: true,
            clienteNombre: true,
            vendedor: { select: { usuario: PERSONA } },
            almacen: PERSONA,
            moneda: true,
            total: true,
            creadoEn: true,
          },
          orderBy: { correlativo: 'desc' },
          skip: (filtro.pagina - 1) * PEDIDOS_POR_PAGINA,
          take: PEDIDOS_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): PedidoResumen => ({
          id: fila.id,
          numero: numeroPedido(fila.correlativo),
          estado: fila.estado as EstadoPedido,
          proforma: {
            id: fila.proforma.id,
            numero: numeroProforma(fila.proforma.serie, fila.proforma.correlativo),
          },
          cliente: { id: fila.clienteId, nombre: fila.clienteNombre },
          vendedor: fila.vendedor.usuario,
          almacen: fila.almacen,
          moneda: fila.moneda as Moneda,
          total: fila.total.toFixed(2),
          creadoEn: fila.creadoEn.toISOString(),
        })),
        total,
        pagina: filtro.pagina,
        porPagina: PEDIDOS_POR_PAGINA,
      };
    });
  }

  /** El detalle. Por aprobar, cada línea dice cuánto hay para reservar en el almacén. */
  async obtener(sesion: SesionValidada, id: string): Promise<Pedido> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const fila = await this.buscar(tx, id);
      if (fila.estado !== 'por_aprobar') return aPedido(fila);
      const libres = await disponibilidad(
        tx,
        fila.almacenId,
        fila.lineas.map((l) => l.productoId),
        { sinPedido: fila.id },
      );
      return aPedido(fila, new Map([...libres].map(([producto, d]) => [producto, d.disponible])));
    });
  }

  /**
   * Crea el pedido de una proforma emitida que el cliente aceptó: copia sus datos y líneas,
   * y la proforma queda aceptada. Todavía no reserva stock. El mismo `idSolicitud` repetido
   * devuelve el mismo pedido.
   */
  async crear(sesion: SesionValidada, datos: DatosPedido): Promise<Pedido> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const repetido = await this.porSolicitud(tx, datos.idSolicitud);
      if (repetido) return aPedido(repetido);
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
      const mientras = await this.porSolicitud(tx, datos.idSolicitud);
      if (mientras) return aPedido(mientras);

      // La proforma, bloqueada: dos pedidos a la vez de la misma proforma no pasan.
      await tx.$queryRaw`SELECT 1 FROM lotiva.proformas WHERE id = ${datos.proformaId}::uuid FOR UPDATE`;
      const proforma = await tx.proforma.findUnique({
        where: { id: datos.proformaId },
        select: {
          id: true,
          serie: true,
          correlativo: true,
          estado: true,
          clienteId: true,
          clienteTipoDocumento: true,
          clienteNumeroDocumento: true,
          clienteNombre: true,
          clienteDireccion: true,
          vendedorId: true,
          moneda: true,
          tipoCambio: true,
          fechaVencimiento: true,
          tasaIgv: true,
          gravado: true,
          igv: true,
          total: true,
          lineas: {
            select: {
              productoId: true,
              codigo: true,
              descripcion: true,
              unidad: true,
              cantidad: true,
              precio: true,
              descuento: true,
              descuentoMonto: true,
              importe: true,
            },
            orderBy: { orden: 'asc' },
          },
        },
      });
      if (!proforma) throw new NotFoundException('Esa proforma no existe en esta empresa');
      const numero = numeroProforma(proforma.serie, proforma.correlativo);
      if (
        proforma.vendedorId !== contexto.usuarioId &&
        !sesion.permisos.includes('proformas.editar')
      ) {
        throw new ForbiddenException('Solo puedes crear pedidos de tus propias proformas');
      }
      if (proforma.estado === 'borrador') {
        throw new ConflictException(`La proforma ${numero} está en borrador: emítela primero`);
      }
      if (!ESTADOS_PROFORMA_CON_PEDIDO.includes(proforma.estado)) {
        throw new ConflictException(`La proforma ${numero} está anulada`);
      }
      const vence = dia(proforma.fechaVencimiento);
      if (vence < diaEnLima(new Date())) {
        throw new ConflictException(
          `La proforma ${numero} venció el ${diaPeru(vence)}: edítala y emítela de nuevo`,
        );
      }
      const vigente = await tx.pedido.findFirst({
        where: { proformaId: proforma.id, estado: { not: 'anulado' } },
        select: { correlativo: true },
      });
      if (vigente) {
        throw new ConflictException(
          `La proforma ${numero} ya tiene el pedido ${numeroPedido(vigente.correlativo)}`,
        );
      }
      const almacen = await tx.almacen.findUnique({
        where: { id: datos.almacenId },
        select: { id: true, nombre: true, activo: true },
      });
      if (!almacen) throw new NotFoundException('Ese almacén no existe en esta empresa');
      if (!almacen.activo) {
        throw new BadRequestException(`El almacén ${almacen.nombre} está desactivado`);
      }

      const correlativo = await siguienteNumero(tx, contexto.empresaId, 'pedido');
      if (correlativo > NUMERO_PEDIDO_MAXIMO) {
        throw new BadRequestException('Se acabaron los números de pedidos');
      }
      const { id } = await tx.pedido.create({
        data: {
          empresaId: contexto.empresaId,
          correlativo,
          proformaId: proforma.id,
          clienteId: proforma.clienteId,
          clienteTipoDocumento: proforma.clienteTipoDocumento,
          clienteNumeroDocumento: proforma.clienteNumeroDocumento,
          clienteNombre: proforma.clienteNombre,
          clienteDireccion: proforma.clienteDireccion,
          vendedorId: proforma.vendedorId,
          almacenId: almacen.id,
          moneda: proforma.moneda,
          tipoCambio: proforma.tipoCambio,
          tasaIgv: proforma.tasaIgv,
          gravado: proforma.gravado,
          igv: proforma.igv,
          total: proforma.total,
          nota: datos.nota,
          idSolicitud: datos.idSolicitud,
          creadoPorId: contexto.usuarioId,
        },
        select: { id: true },
      });
      await tx.pedidoLinea.createMany({
        data: proforma.lineas.map((l, orden) => ({
          empresaId: contexto.empresaId,
          pedidoId: id,
          orden,
          ...l,
        })),
      });
      if (proforma.estado !== 'aceptada') {
        await tx.proforma.update({
          where: { id: proforma.id },
          data: { estado: 'aceptada' },
          select: { id: true },
        });
      }
      const pedido = aPedido(await this.buscar(tx, id));
      await this.auditar(tx, contexto, id, 'crear_pedido', null, fotoAuditoria(pedido));
      return pedido;
    });
  }

  /**
   * Aprueba el pedido y reserva su stock: cada producto debe tener en el almacén stock no
   * vencido que no esté reservado por otros pedidos aprobados (ejemplo aprobado 3).
   */
  async aprobar(sesion: SesionValidada, id: string): Promise<Pedido> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const fila = await this.buscar(tx, id, true);
      this.exigirEstado(fila, 'aprobar');
      const almacen = await tx.almacen.findUnique({
        where: { id: fila.almacenId },
        select: { activo: true },
      });
      if (!almacen?.activo) {
        throw new BadRequestException(
          `El almacén ${fila.almacen.nombre} está desactivado: actívalo para aprobar`,
        );
      }
      const pedidas = sumarPorProducto(
        fila.lineas.map((l) => ({ productoId: l.productoId, cantidad: texto(l.cantidad) })),
      );
      // Bloquea los productos: otra aprobación o salida de los mismos espera a esta.
      await bloquearProductos(tx, contexto.empresaId, [...pedidas.keys()]);
      const libres = await disponibilidad(tx, fila.almacenId, [...pedidas.keys()], {
        sinPedido: id,
      });
      for (const [productoId, cantidad] of pedidas) {
        const disponible = libres.get(productoId)?.disponible ?? '0';
        if (compararCantidades(cantidad, disponible) > 0) {
          const linea = fila.lineas.find((l) => l.productoId === productoId);
          const unidad = linea?.unidad ?? '';
          throw new ConflictException(
            `No alcanza ${linea?.codigo ?? ''}: el pedido pide ${formatearCantidad(cantidad)} ${unidad} ` +
              `y solo hay ${formatearCantidad(disponible)} ${unidad} disponibles en ${fila.almacen.nombre}`,
          );
        }
      }
      await tx.pedido.update({
        where: { id },
        data: { estado: 'aprobado', aprobadoPorId: contexto.usuarioId, aprobadoEn: new Date() },
        select: { id: true },
      });
      const pedido = aPedido(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        id,
        'aprobar_pedido',
        { estado: ETIQUETAS_ESTADOS_PEDIDO.por_aprobar },
        { estado: ETIQUETAS_ESTADOS_PEDIDO.aprobado, numero: pedido.numero },
      );
      return pedido;
    });
  }

  /** Anula el pedido (libera su reserva). La proforma vuelve a emitida para poder editarla. */
  async anular(sesion: SesionValidada, id: string, motivo: string): Promise<Pedido> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const fila = await this.buscar(tx, id, true);
      this.exigirEstado(fila, 'anular');
      await tx.pedido.update({
        where: { id },
        data: {
          estado: 'anulado',
          anuladoPorId: contexto.usuarioId,
          anuladoEn: new Date(),
          motivoAnulacion: motivo,
        },
        select: { id: true },
      });
      await tx.proforma.updateMany({
        where: { id: fila.proforma.id, estado: 'aceptada' },
        data: { estado: 'emitida' },
      });
      const pedido = aPedido(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        id,
        'anular_pedido',
        { estado: ETIQUETAS_ESTADOS_PEDIDO[fila.estado as EstadoPedido] },
        { estado: ETIQUETAS_ESTADOS_PEDIDO.anulado, numero: pedido.numero, motivo },
      );
      return pedido;
    });
  }

  private exigirEstado(fila: Fila, accion: 'aprobar' | 'anular'): void {
    const numero = numeroPedido(fila.correlativo);
    if (fila.estado === 'anulado') {
      throw new ConflictException(`El pedido ${numero} está anulado`);
    }
    if (fila.estado === 'despachado') {
      throw new ConflictException(`El pedido ${numero} ya se despachó completo`);
    }
    if (accion === 'aprobar' && fila.estado === 'aprobado') {
      throw new ConflictException(`El pedido ${numero} ya está aprobado`);
    }
    // Lo preparado se anula primero; lo que salió se devolverá con la nota de crédito (5f).
    if (accion === 'anular' && fila.despachos.some((d) => d.estado === 'despachado')) {
      throw new ConflictException(
        `El pedido ${numero} ya tiene despachos que salieron: no se puede anular`,
      );
    }
    if (accion === 'anular' && fila.despachos.some((d) => d.estado === 'preparado')) {
      throw new ConflictException(
        `El pedido ${numero} tiene despachos preparados: anúlalos antes de anular el pedido`,
      );
    }
  }

  /** Número de pedido, número de proforma, o nombre o documento del cliente. */
  private busqueda(busqueda: string): Prisma.PedidoWhereInput[] {
    const termino = busqueda.trim();
    const condiciones: Prisma.PedidoWhereInput[] = [
      { clienteNombre: { contains: termino, mode: 'insensitive' } },
      { clienteNumeroDocumento: { startsWith: termino } },
    ];
    const pedido = /^(?:PE-?)?0*(\d{1,8})$/i.exec(termino);
    if (pedido?.[1]) condiciones.push({ correlativo: Number(pedido[1]) });
    const proforma = /^([A-Z0-9]{1,4})-0*(\d{1,8})$/i.exec(termino);
    if (proforma?.[1] && proforma[2]) {
      condiciones.push({
        proforma: { serie: proforma[1].toUpperCase(), correlativo: Number(proforma[2]) },
      });
    }
    return condiciones;
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'crear_pedido' | 'aprobar_pedido' | 'anular_pedido',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'pedido',
        entidadId: id,
        accion,
        ...(anterior ? { valorAnterior: anterior } : {}),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.pedido.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<Fila> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.pedidos WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.pedido.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese pedido no existe en esta empresa');
    return fila;
  }
}
