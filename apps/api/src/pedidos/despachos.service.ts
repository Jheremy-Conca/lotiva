import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ETIQUETAS_ESTADOS_PEDIDO,
  NUMERO_DESPACHO_MAXIMO,
  compararCantidades,
  diaEnLima,
  estaVencido,
  formatearCantidad,
  normalizarCantidad,
  numeroDespacho,
  numeroPedido,
  ordenarPorVencimiento,
  proponerPorVencimiento,
  restarCantidades,
  sumarPorProducto,
  validarCantidadEnUnidad,
  type DatosDespacho,
  type Despacho,
  type LoteParaDespacho,
  type PreparacionDespacho,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { disponibilidad } from '../inventario/reservas.js';
import { bloquearExistencias, bloquearProductos, mover } from '../inventario/stock.js';
import { siguienteNumero } from '../productos/numeracion.js';

const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');
const PERSONA = { select: { id: true, nombre: true } } as const;

const CAMPOS = {
  id: true,
  correlativo: true,
  pedido: { select: { id: true, correlativo: true, clienteNombre: true } },
  almacen: PERSONA,
  nota: true,
  creadoPor: PERSONA,
  creadoEn: true,
  lineas: {
    select: {
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      loteCodigo: true,
      vencimiento: true,
      cantidad: true,
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.DespachoSelect;

type Fila = Prisma.DespachoGetPayload<{ select: typeof CAMPOS }>;

function aDespacho(fila: Fila): Despacho {
  return {
    id: fila.id,
    numero: numeroDespacho(fila.correlativo),
    pedido: { id: fila.pedido.id, numero: numeroPedido(fila.pedido.correlativo) },
    almacen: fila.almacen,
    cliente: fila.pedido.clienteNombre,
    nota: fila.nota,
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
    lineas: fila.lineas.map((l) => ({
      productoId: l.productoId,
      codigo: l.codigo,
      descripcion: l.descripcion,
      unidad: l.unidad as Unidad,
      lote: l.loteCodigo,
      vencimiento: l.vencimiento ? dia(l.vencimiento) : null,
      cantidad: texto(l.cantidad),
    })),
  };
}

interface ProductoDelPedido {
  productoId: string;
  codigo: string;
  descripcion: string;
  unidad: Unidad;
  pedido: string;
  despachado: string;
  pendiente: string;
}

/**
 * Despachos (paso 5b). Sacan del almacén del pedido lo que este reservó, lote por lote, y
 * cada salida queda en el kardex. Puede haber varios por pedido: lo que falta sigue
 * reservado. Cuando sale todo, el pedido queda "despachado". No se editan ni se borran.
 *
 * Orden de bloqueo (el de stock.ts): el pedido, el costo de cada producto y el stock de cada
 * lote. Así dos despachos a la vez del mismo stock no lo dejan negativo.
 */
@Injectable()
export class DespachosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Lo que falta despachar del pedido, con sus lotes y la propuesta (vence antes, sale antes). */
  async preparar(sesion: SesionValidada, pedidoId: string): Promise<PreparacionDespacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const pedido = await this.pedido(tx, pedidoId);
      const productos = await this.pendientes(tx, pedido);
      const hoy = diaEnLima(new Date());
      const existencias = await tx.existencia.findMany({
        where: {
          almacenId: pedido.almacenId,
          productoId: { in: productos.map((p) => p.productoId) },
          cantidad: { gt: 0 },
        },
        select: {
          productoId: true,
          loteId: true,
          cantidad: true,
          ingresadoEn: true,
          lote: { select: { codigo: true, vencimiento: true } },
        },
      });
      return {
        pedido: { id: pedido.id, numero: numeroPedido(pedido.correlativo) },
        almacen: pedido.almacen,
        cliente: pedido.clienteNombre,
        productos: productos.map((producto) => {
          const lotes = ordenarPorVencimiento(
            existencias
              .filter((e) => e.productoId === producto.productoId)
              .map((e): LoteParaDespacho => {
                const vencimiento = e.lote.vencimiento ? dia(e.lote.vencimiento) : null;
                return {
                  loteId: e.loteId,
                  lote: e.lote.codigo,
                  vencimiento,
                  cantidad: texto(e.cantidad),
                  ingresadoEn: e.ingresadoEn.toISOString(),
                  vencido: estaVencido(vencimiento, hoy),
                };
              }),
          );
          const { lineas, faltante } = proponerPorVencimiento(lotes, producto.pendiente, hoy);
          return { ...producto, lotes, propuesta: lineas, faltante };
        }),
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const fila = await tx.despacho.findUnique({ where: { id }, select: CAMPOS });
      if (!fila) throw new NotFoundException('Ese despacho no existe en esta empresa');
      return aDespacho(fila);
    });
  }

  /**
   * Registra la salida. Cada línea dice de qué lote sale cuánto. No sale más de lo que falta
   * del pedido, ni de un lote vencido, ni lo reservado por otros pedidos. El mismo
   * `idSolicitud` repetido devuelve el mismo despacho.
   */
  async registrar(sesion: SesionValidada, datos: DatosDespacho): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const repetido = await this.porSolicitud(tx, datos.idSolicitud);
      if (repetido) return aDespacho(repetido);
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
      const mientras = await this.porSolicitud(tx, datos.idSolicitud);
      if (mientras) return aDespacho(mientras);

      // 1. El pedido, bloqueado: dos despachos del mismo pedido van uno tras otro.
      const pedido = await this.pedido(tx, datos.pedidoId, true);
      const almacen = await tx.almacen.findUnique({
        where: { id: pedido.almacenId },
        select: { activo: true },
      });
      if (!almacen?.activo) {
        throw new BadRequestException(
          `El almacén ${pedido.almacen.nombre} está desactivado: actívalo para despachar`,
        );
      }
      const productos = new Map((await this.pendientes(tx, pedido)).map((p) => [p.productoId, p]));

      // Revisa cada línea: producto del pedido, lote del producto, no vencido, sin repetir.
      const hoy = diaEnLima(new Date());
      const lotes = new Map(
        (
          await tx.lote.findMany({
            where: { id: { in: [...new Set(datos.lineas.map((l) => l.loteId))] } },
            select: { id: true, productoId: true, codigo: true, vencimiento: true },
          })
        ).map((l) => [l.id, { ...l, vencimiento: l.vencimiento ? dia(l.vencimiento) : null }]),
      );
      const vistas = new Set<string>();
      const lineas = datos.lineas.map((linea, indice) => {
        const fila = `Línea ${String(indice + 1)}`;
        const producto = productos.get(linea.productoId);
        if (!producto) {
          throw new BadRequestException(`${fila}: ese producto no está en el pedido`);
        }
        const lote = lotes.get(linea.loteId);
        if (!lote || lote.productoId !== linea.productoId) {
          throw new BadRequestException(`${fila}: ese lote no es de ${producto.codigo}`);
        }
        if (vistas.has(linea.loteId)) {
          throw new BadRequestException(
            `${fila}: el lote ${lote.codigo} de ${producto.codigo} está repetido`,
          );
        }
        vistas.add(linea.loteId);
        const errorUnidad = validarCantidadEnUnidad(linea.cantidad, producto.unidad);
        if (errorUnidad) throw new BadRequestException(`${fila}: ${errorUnidad}`);
        if (estaVencido(lote.vencimiento, hoy)) {
          throw new ConflictException(
            `El lote ${lote.codigo} de ${producto.codigo} venció el ${diaPeru(lote.vencimiento ?? '')}: ` +
              'un lote vencido no sale por despacho, solo por ajuste',
          );
        }
        return { ...linea, producto, lote };
      });

      // No sale más de lo que falta del pedido.
      const pedidas = sumarPorProducto(lineas);
      for (const [productoId, cantidad] of pedidas) {
        const producto = productos.get(productoId);
        if (!producto) continue;
        if (compararCantidades(cantidad, producto.pendiente) > 0) {
          throw new ConflictException(
            `De ${producto.codigo} faltan despachar ${formatearCantidad(producto.pendiente)} ${producto.unidad}: ` +
              `no pueden salir ${formatearCantidad(cantidad)} ${producto.unidad}`,
          );
        }
      }

      // 2 y 3. Costos y stock, bloqueados en orden.
      const costos = await bloquearProductos(tx, contexto.empresaId, [...pedidas.keys()]);
      await bloquearExistencias(
        tx,
        contexto.empresaId,
        lineas.map((l) => ({
          almacenId: pedido.almacenId,
          productoId: l.productoId,
          loteId: l.loteId,
        })),
      );
      // No toma lo reservado por otros pedidos (si una merma se llevó parte del stock).
      const libres = await disponibilidad(tx, pedido.almacenId, [...pedidas.keys()], {
        sinPedido: pedido.id,
      });
      for (const [productoId, cantidad] of pedidas) {
        const producto = productos.get(productoId);
        const libre = libres.get(productoId)?.disponible ?? '0';
        if (producto && compararCantidades(cantidad, libre) > 0) {
          throw new ConflictException(
            `De ${producto.codigo} solo hay ${formatearCantidad(libre)} ${producto.unidad} para este pedido en ` +
              `${pedido.almacen.nombre}: el resto está vencido o reservado para otros pedidos`,
          );
        }
      }

      const correlativo = await siguienteNumero(tx, contexto.empresaId, 'despacho');
      if (correlativo > NUMERO_DESPACHO_MAXIMO) {
        throw new BadRequestException('Se acabaron los números de despachos');
      }
      const numero = numeroDespacho(correlativo);
      const { id } = await tx.despacho.create({
        data: {
          empresaId: contexto.empresaId,
          correlativo,
          pedidoId: pedido.id,
          almacenId: pedido.almacenId,
          nota: datos.nota,
          idSolicitud: datos.idSolicitud,
          creadoPorId: contexto.usuarioId,
        },
        select: { id: true },
      });
      await tx.despachoLinea.createMany({
        data: lineas.map((l, orden) => ({
          empresaId: contexto.empresaId,
          despachoId: id,
          orden,
          productoId: l.productoId,
          codigo: l.producto.codigo,
          descripcion: l.producto.descripcion,
          unidad: l.producto.unidad,
          loteId: l.loteId,
          loteCodigo: l.lote.codigo,
          vencimiento: l.lote.vencimiento ? new Date(`${l.lote.vencimiento}T00:00:00Z`) : null,
          cantidad: l.cantidad,
        })),
      });
      for (const l of lineas) {
        await mover(tx, contexto, costos, {
          tipo: 'despacho_salida',
          efecto: 'salida',
          almacenId: pedido.almacenId,
          productoId: l.productoId,
          loteId: l.loteId,
          unidad: l.producto.unidad,
          cantidad: `-${l.cantidad}`,
          costoUnitario: costos.get(l.productoId)?.costoPromedio ?? '0',
          despachoId: id,
          sinStock: (hay) =>
            `El lote ${l.lote.codigo} de ${l.producto.codigo} tiene ${formatearCantidad(hay)} ${l.producto.unidad} ` +
            `en ${pedido.almacen.nombre}: no pueden salir ${formatearCantidad(l.cantidad)}`,
        });
      }

      // Si ya salió todo, el pedido queda despachado y deja de reservar.
      const completo = [...productos.values()].every(
        (p) =>
          compararCantidades(
            restarCantidades(p.pendiente, pedidas.get(p.productoId) ?? '0'),
            '0',
          ) === 0,
      );
      if (completo) {
        await tx.pedido.update({
          where: { id: pedido.id },
          data: { estado: 'despachado' },
          select: { id: true },
        });
      }
      const despacho = aDespacho(await this.buscar(tx, id));
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'pedido',
          entidadId: pedido.id,
          accion: 'registrar_despacho',
          valorAnterior: { estado: ETIQUETAS_ESTADOS_PEDIDO.aprobado },
          valorNuevo: {
            numero,
            pedido: numeroPedido(pedido.correlativo),
            estado: ETIQUETAS_ESTADOS_PEDIDO[completo ? 'despachado' : 'aprobado'],
            almacen: pedido.almacen.nombre,
            lineas: despacho.lineas
              .map(
                (l) =>
                  `${l.codigo} lote ${l.lote}` +
                  (l.vencimiento ? ` (vence ${diaPeru(l.vencimiento)})` : '') +
                  `: ${formatearCantidad(l.cantidad)} ${l.unidad}`,
              )
              .join('; '),
            ...(datos.nota ? { nota: datos.nota } : {}),
          },
        },
        select: { id: true },
      });
      return despacho;
    });
  }

  /** El pedido, que debe estar aprobado (con reserva) para despachar. */
  private async pedido(tx: Transaccion, id: string, bloquear = false) {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.pedidos WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const pedido = await tx.pedido.findUnique({
      where: { id },
      select: {
        id: true,
        correlativo: true,
        estado: true,
        almacenId: true,
        almacen: PERSONA,
        clienteNombre: true,
        lineas: {
          select: {
            productoId: true,
            codigo: true,
            descripcion: true,
            unidad: true,
            cantidad: true,
          },
          orderBy: { orden: 'asc' },
        },
      },
    });
    if (!pedido) throw new NotFoundException('Ese pedido no existe en esta empresa');
    const numero = numeroPedido(pedido.correlativo);
    if (pedido.estado === 'por_aprobar') {
      throw new ConflictException(
        `El pedido ${numero} no está aprobado: apruébalo para despacharlo`,
      );
    }
    if (pedido.estado === 'despachado') {
      throw new ConflictException(`El pedido ${numero} ya se despachó completo`);
    }
    if (pedido.estado === 'anulado') {
      throw new ConflictException(`El pedido ${numero} está anulado`);
    }
    return pedido;
  }

  /** Por producto: lo que pide el pedido, lo que ya salió y lo que falta. */
  private async pendientes(
    tx: Transaccion,
    pedido: Awaited<ReturnType<DespachosService['pedido']>>,
  ): Promise<ProductoDelPedido[]> {
    const pedidas = sumarPorProducto(
      pedido.lineas.map((l) => ({ productoId: l.productoId, cantidad: texto(l.cantidad) })),
    );
    const salidas = await tx.despachoLinea.groupBy({
      by: ['productoId'],
      where: { despacho: { pedidoId: pedido.id } },
      _sum: { cantidad: true },
    });
    const despachadas = new Map(
      salidas.map((s) => [s.productoId, s._sum.cantidad ? texto(s._sum.cantidad) : '0']),
    );
    return [...pedidas].map(([productoId, cantidad]) => {
      const linea = pedido.lineas.find((l) => l.productoId === productoId);
      const despachado = despachadas.get(productoId) ?? '0';
      return {
        productoId,
        codigo: linea?.codigo ?? '',
        descripcion: linea?.descripcion ?? '',
        unidad: (linea?.unidad ?? 'unidad') as Unidad,
        pedido: cantidad,
        despachado,
        pendiente: restarCantidades(cantidad, despachado),
      };
    });
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.despacho.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Fila> {
    const fila = await tx.despacho.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese despacho no existe en esta empresa');
    return fila;
  }
}
