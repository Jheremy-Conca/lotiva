import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ETIQUETAS_ESTADOS_DESPACHO,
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
  type CorreccionDespacho,
  type DatosDespacho,
  type Despacho,
  type EstadoDespacho,
  type LineaDespachoDatos,
  type LoteParaDespacho,
  type PreparacionDespacho,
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
  estado: true,
  pedidoId: true,
  pedido: { select: { id: true, correlativo: true, clienteNombre: true } },
  almacen: PERSONA,
  nota: true,
  creadoPor: PERSONA,
  creadoEn: true,
  actualizadoEn: true,
  despachadoPor: PERSONA,
  despachadoEn: true,
  anuladoPor: PERSONA,
  anuladoEn: true,
  motivoAnulacion: true,
  lineas: {
    select: {
      productoId: true,
      loteId: true,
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
    estado: fila.estado as EstadoDespacho,
    pedido: { id: fila.pedido.id, numero: numeroPedido(fila.pedido.correlativo) },
    almacen: fila.almacen,
    cliente: fila.pedido.clienteNombre,
    nota: fila.nota,
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
    actualizadoEn: fila.actualizadoEn.toISOString(),
    salida:
      fila.despachadoPor && fila.despachadoEn
        ? { por: fila.despachadoPor, en: fila.despachadoEn.toISOString() }
        : null,
    anulacion:
      fila.anuladoPor && fila.anuladoEn && fila.motivoAnulacion
        ? { por: fila.anuladoPor, en: fila.anuladoEn.toISOString(), motivo: fila.motivoAnulacion }
        : null,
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

/** Cómo queda el despacho en la auditoría, en textos. */
function lineasEnTexto(despacho: Despacho): string {
  return despacho.lineas
    .map(
      (l) =>
        `${l.codigo} lote ${l.lote}` +
        (l.vencimiento ? ` (vence ${diaPeru(l.vencimiento)})` : '') +
        `: ${formatearCantidad(l.cantidad)} ${l.unidad}`,
    )
    .join('; ');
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

type PedidoParaDespacho = Awaited<ReturnType<DespachosService['pedido']>>;

/**
 * Despachos (paso 5b), en dos pasos.
 *
 * 1. Preparar: el almacén elige lotes y cantidades. No mueve stock: lo del pedido sigue
 *    reservado. Se puede corregir (reemplaza las líneas) o anular, con motivo.
 * 2. Despachar: sale del stock lote por lote y queda en el kardex. Si un lote venció entre la
 *    preparación y la salida, no sale: hay que corregir el despacho.
 *
 * Un pedido puede tener varios despachos. Cuando sale todo, el pedido queda "despachado".
 * Orden de bloqueo (el de stock.ts): el pedido, el despacho, el costo de cada producto y el
 * stock de cada lote. Así dos salidas a la vez del mismo stock no lo dejan negativo.
 */
@Injectable()
export class DespachosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /**
   * Lo que falta preparar del pedido, con sus lotes y la propuesta (vence antes, sale antes).
   * Con `despachoId` (corregir), cuenta como libre lo de ese despacho y propone sus líneas.
   */
  async preparacion(
    sesion: SesionValidada,
    pedidoId: string | null,
    despachoId?: string,
  ): Promise<PreparacionDespacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const despacho = despachoId ? await this.buscarPreparado(tx, despachoId) : null;
      const pedido = await this.pedido(tx, despacho?.pedidoId ?? pedidoId ?? '');
      const productos = await this.pendientes(tx, pedido, despacho?.id);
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
        despacho: despacho
          ? {
              id: despacho.id,
              numero: numeroDespacho(despacho.correlativo),
              actualizadoEn: despacho.actualizadoEn.toISOString(),
            }
          : null,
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
          const actuales = despacho?.lineas
            .filter((l) => l.productoId === producto.productoId)
            .map((l) => ({ loteId: l.loteId, cantidad: texto(l.cantidad) }));
          return { ...producto, lotes, propuesta: actuales ?? lineas, faltante };
        }),
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aDespacho(await this.buscar(tx, id)));
  }

  /**
   * Prepara un despacho: guarda lotes y cantidades, sin mover stock. No pasa de lo que falta
   * del pedido ni usa lotes vencidos. El mismo `idSolicitud` repetido devuelve el mismo.
   */
  async preparar(sesion: SesionValidada, datos: DatosDespacho): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const repetido = await this.porSolicitud(tx, datos.idSolicitud);
      if (repetido) return aDespacho(repetido);
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
      const mientras = await this.porSolicitud(tx, datos.idSolicitud);
      if (mientras) return aDespacho(mientras);

      // El pedido, bloqueado: dos preparaciones del mismo pedido van una tras otra.
      const pedido = await this.pedido(tx, datos.pedidoId, true);
      await this.exigirAlmacenActivo(tx, pedido);
      const lineas = await this.revisarLineas(tx, pedido, datos.lineas);

      const correlativo = await siguienteNumero(tx, contexto.empresaId, 'despacho');
      if (correlativo > NUMERO_DESPACHO_MAXIMO) {
        throw new BadRequestException('Se acabaron los números de despachos');
      }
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
      await this.guardarLineas(tx, contexto, id, lineas);
      const despacho = aDespacho(await this.buscar(tx, id));
      await this.auditar(tx, contexto, pedido.id, 'preparar_despacho', null, {
        numero: despacho.numero,
        pedido: despacho.pedido.numero,
        estado: ETIQUETAS_ESTADOS_DESPACHO.preparado,
        almacen: despacho.almacen.nombre,
        lineas: lineasEnTexto(despacho),
        ...(despacho.nota ? { nota: despacho.nota } : {}),
      });
      return despacho;
    });
  }

  /** Corrige un despacho preparado: reemplaza la nota y las líneas. */
  async corregir(sesion: SesionValidada, id: string, datos: CorreccionDespacho): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id);
      await tx.$queryRaw`SELECT 1 FROM lotiva.pedidos WHERE id = ${actual.pedidoId}::uuid FOR UPDATE`;
      const fila = await this.buscarPreparado(tx, id, true);
      const pedido = await this.pedido(tx, actual.pedidoId);
      if (fila.actualizadoEn.toISOString() !== datos.actualizadoEn) {
        throw new ConflictException(
          `Otra persona cambió el despacho ${numeroDespacho(fila.correlativo)}: vuelve a abrirlo`,
        );
      }
      await this.exigirAlmacenActivo(tx, pedido);
      const lineas = await this.revisarLineas(tx, pedido, datos.lineas, id);
      const antes = aDespacho(fila);
      await tx.despachoLinea.deleteMany({ where: { despachoId: id } });
      await this.guardarLineas(tx, contexto, id, lineas);
      await tx.despacho.update({
        where: { id },
        data: { nota: datos.nota, actualizadoEn: new Date() },
        select: { id: true },
      });
      const despacho = aDespacho(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        pedido.id,
        'corregir_despacho',
        { numero: antes.numero, lineas: lineasEnTexto(antes), nota: antes.nota },
        { numero: despacho.numero, lineas: lineasEnTexto(despacho), nota: despacho.nota },
      );
      return despacho;
    });
  }

  /** Anula un despacho preparado, con motivo. Lo del pedido sigue reservado. */
  async anular(sesion: SesionValidada, id: string, motivo: string): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id);
      await tx.$queryRaw`SELECT 1 FROM lotiva.pedidos WHERE id = ${actual.pedidoId}::uuid FOR UPDATE`;
      const fila = await this.buscarPreparado(tx, id, true);
      await tx.despacho.update({
        where: { id },
        data: {
          estado: 'anulado',
          anuladoPorId: contexto.usuarioId,
          anuladoEn: new Date(),
          motivoAnulacion: motivo,
        },
        select: { id: true },
      });
      const despacho = aDespacho(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        fila.pedidoId,
        'anular_despacho',
        { numero: despacho.numero, estado: ETIQUETAS_ESTADOS_DESPACHO.preparado },
        { numero: despacho.numero, estado: ETIQUETAS_ESTADOS_DESPACHO.anulado, motivo },
      );
      return despacho;
    });
  }

  /**
   * Saca del stock lo preparado: un movimiento del kardex por lote. Revisa otra vez que
   * ningún lote haya vencido, que haya stock y que no tome lo reservado por otros pedidos.
   */
  async despachar(sesion: SesionValidada, id: string): Promise<Despacho> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id);
      // 1. El pedido, y luego el despacho, bloqueados.
      await tx.$queryRaw`SELECT 1 FROM lotiva.pedidos WHERE id = ${actual.pedidoId}::uuid FOR UPDATE`;
      const fila = await this.buscarPreparado(tx, id, true);
      const pedido = await this.pedido(tx, actual.pedidoId);
      const numero = numeroDespacho(fila.correlativo);
      await this.exigirAlmacenActivo(tx, pedido);

      const hoy = diaEnLima(new Date());
      const lotes = await tx.lote.findMany({
        where: { id: { in: fila.lineas.map((l) => l.loteId) } },
        select: { id: true, codigo: true, vencimiento: true },
      });
      for (const linea of fila.lineas) {
        const lote = lotes.find((l) => l.id === linea.loteId);
        const vence = lote?.vencimiento ? dia(lote.vencimiento) : null;
        if (estaVencido(vence, hoy)) {
          throw new ConflictException(
            `El lote ${linea.loteCodigo} de ${linea.codigo} venció el ${diaPeru(vence ?? '')}: ` +
              `no sale por despacho. Corrige el despacho ${numero} y elige otro lote`,
          );
        }
      }

      const pedidas = sumarPorProducto(
        fila.lineas.map((l) => ({ productoId: l.productoId, cantidad: texto(l.cantidad) })),
      );
      // 2 y 3. Costos y stock, bloqueados en orden.
      const costos = await bloquearProductos(tx, contexto.empresaId, [...pedidas.keys()]);
      await bloquearExistencias(
        tx,
        contexto.empresaId,
        fila.lineas.map((l) => ({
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
        const linea = fila.lineas.find((l) => l.productoId === productoId);
        const libre = libres.get(productoId)?.disponible ?? '0';
        if (linea && compararCantidades(cantidad, libre) > 0) {
          throw new ConflictException(
            `De ${linea.codigo} solo hay ${formatearCantidad(libre)} ${linea.unidad} para este pedido en ` +
              `${pedido.almacen.nombre}: el resto está vencido o reservado para otros pedidos`,
          );
        }
      }
      // Desde aquí las líneas ya no cambian (lo asegura un disparador en la base).
      await tx.despacho.update({
        where: { id },
        data: {
          estado: 'despachado',
          despachadoPorId: contexto.usuarioId,
          despachadoEn: new Date(),
        },
        select: { id: true },
      });
      for (const l of fila.lineas) {
        const cantidad = texto(l.cantidad);
        await mover(tx, contexto, costos, {
          tipo: 'despacho_salida',
          efecto: 'salida',
          almacenId: pedido.almacenId,
          productoId: l.productoId,
          loteId: l.loteId,
          unidad: l.unidad as Unidad,
          cantidad: `-${cantidad}`,
          costoUnitario: costos.get(l.productoId)?.costoPromedio ?? '0',
          despachoId: id,
          sinStock: (hay) =>
            `El lote ${l.loteCodigo} de ${l.codigo} tiene ${formatearCantidad(hay)} ${l.unidad} ` +
            `en ${pedido.almacen.nombre}: no pueden salir ${formatearCantidad(cantidad)}`,
        });
      }

      // Si ya salió todo, el pedido queda despachado y deja de reservar.
      const despues = await this.pendientes(tx, pedido, undefined, 'salido');
      const completo = despues.every((p) => compararCantidades(p.pendiente, '0') === 0);
      if (completo) {
        await tx.pedido.update({
          where: { id: pedido.id },
          data: { estado: 'despachado' },
          select: { id: true },
        });
      }
      const despacho = aDespacho(await this.buscar(tx, id));
      await this.auditar(
        tx,
        contexto,
        pedido.id,
        'registrar_despacho',
        { numero, estado: ETIQUETAS_ESTADOS_DESPACHO.preparado },
        {
          numero,
          estado: ETIQUETAS_ESTADOS_DESPACHO.despachado,
          pedido: `${numeroPedido(pedido.correlativo)} (${ETIQUETAS_ESTADOS_PEDIDO[completo ? 'despachado' : 'aprobado']})`,
          lineas: lineasEnTexto(despacho),
        },
      );
      return despacho;
    });
  }

  /** Revisa las líneas: del pedido, lote del producto, no vencido, sin repetir, sin pasarse. */
  private async revisarLineas(
    tx: Transaccion,
    pedido: PedidoParaDespacho,
    datos: readonly LineaDespachoDatos[],
    sinDespacho?: string,
  ) {
    const productos = new Map(
      (await this.pendientes(tx, pedido, sinDespacho)).map((p) => [p.productoId, p]),
    );
    const hoy = diaEnLima(new Date());
    const lotes = new Map(
      (
        await tx.lote.findMany({
          where: { id: { in: [...new Set(datos.map((l) => l.loteId))] } },
          select: { id: true, productoId: true, codigo: true, vencimiento: true },
        })
      ).map((l) => [l.id, { ...l, vencimiento: l.vencimiento ? dia(l.vencimiento) : null }]),
    );
    const vistas = new Set<string>();
    const lineas = datos.map((linea, indice) => {
      const fila = `Línea ${String(indice + 1)}`;
      const producto = productos.get(linea.productoId);
      if (!producto) throw new BadRequestException(`${fila}: ese producto no está en el pedido`);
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
    // El lote debe tener ese stock ahora; se revisa otra vez, con bloqueo, al despachar.
    const existencias = await tx.existencia.findMany({
      where: { almacenId: pedido.almacenId, loteId: { in: [...vistas] } },
      select: { loteId: true, cantidad: true },
    });
    for (const l of lineas) {
      const hay = existencias.find((e) => e.loteId === l.loteId);
      const cantidad = hay ? texto(hay.cantidad) : '0';
      if (compararCantidades(l.cantidad, cantidad) > 0) {
        throw new ConflictException(
          `El lote ${l.lote.codigo} de ${l.producto.codigo} tiene ${formatearCantidad(cantidad)} ` +
            `${l.producto.unidad} en ${pedido.almacen.nombre}: no pueden salir ${formatearCantidad(l.cantidad)}`,
        );
      }
    }
    for (const [productoId, cantidad] of sumarPorProducto(lineas)) {
      const producto = productos.get(productoId);
      if (producto && compararCantidades(cantidad, producto.pendiente) > 0) {
        throw new ConflictException(
          `De ${producto.codigo} faltan preparar ${formatearCantidad(producto.pendiente)} ${producto.unidad}: ` +
            `no pueden salir ${formatearCantidad(cantidad)} ${producto.unidad}`,
        );
      }
    }
    return lineas;
  }

  private async guardarLineas(
    tx: Transaccion,
    contexto: ContextoSesion,
    despachoId: string,
    lineas: Awaited<ReturnType<DespachosService['revisarLineas']>>,
  ): Promise<void> {
    await tx.despachoLinea.createMany({
      data: lineas.map((l, orden) => ({
        empresaId: contexto.empresaId,
        despachoId,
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
  }

  private async exigirAlmacenActivo(tx: Transaccion, pedido: PedidoParaDespacho): Promise<void> {
    const almacen = await tx.almacen.findUnique({
      where: { id: pedido.almacenId },
      select: { activo: true },
    });
    if (!almacen?.activo) {
      throw new BadRequestException(
        `El almacén ${pedido.almacen.nombre} está desactivado: actívalo para despachar`,
      );
    }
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

  /**
   * Por producto: lo que pide el pedido, lo que ya ocupan sus despachos y lo que falta.
   * `ocupado` = preparados y despachados (para preparar), o solo lo que salió.
   */
  private async pendientes(
    tx: Transaccion,
    pedido: PedidoParaDespacho,
    sinDespacho?: string,
    cuenta: 'ocupado' | 'salido' = 'ocupado',
  ): Promise<ProductoDelPedido[]> {
    const pedidas = sumarPorProducto(
      pedido.lineas.map((l) => ({ productoId: l.productoId, cantidad: texto(l.cantidad) })),
    );
    const salidas = await tx.despachoLinea.groupBy({
      by: ['productoId'],
      where: {
        despacho: {
          pedidoId: pedido.id,
          estado: cuenta === 'salido' ? 'despachado' : { in: ['preparado', 'despachado'] },
          ...(sinDespacho ? { id: { not: sinDespacho } } : {}),
        },
      },
      _sum: { cantidad: true },
    });
    const ocupadas = new Map(
      salidas.map((s) => [s.productoId, s._sum.cantidad ? texto(s._sum.cantidad) : '0']),
    );
    return [...pedidas].map(([productoId, cantidad]) => {
      const linea = pedido.lineas.find((l) => l.productoId === productoId);
      const despachado = ocupadas.get(productoId) ?? '0';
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

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    pedidoId: string,
    accion: 'preparar_despacho' | 'corregir_despacho' | 'anular_despacho' | 'registrar_despacho',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'pedido',
        entidadId: pedidoId,
        accion,
        ...(anterior ? { valorAnterior: anterior } : {}),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  /** El despacho, que debe estar preparado. */
  private async buscarPreparado(tx: Transaccion, id: string, bloquear = false): Promise<Fila> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.despachos WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await this.buscar(tx, id);
    const numero = numeroDespacho(fila.correlativo);
    if (fila.estado === 'despachado') {
      throw new ConflictException(`El despacho ${numero} ya salió del almacén`);
    }
    if (fila.estado === 'anulado')
      throw new ConflictException(`El despacho ${numero} está anulado`);
    return fila;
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
