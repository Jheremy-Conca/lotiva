import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AJUSTES_POR_PAGINA,
  ETIQUETAS_TIPOS_AJUSTE,
  NUMERO_AJUSTE_MAXIMO,
  compararCantidades,
  costoSalida,
  diaEnLima,
  esEntrada,
  formatearCantidad,
  normalizarCantidad,
  numeroAjuste,
  totales,
  validarCantidadEnUnidad,
  type Ajuste,
  type AjusteResumen,
  type ConsultaLotesDisponibles,
  type DatosAjuste,
  type FiltroAjustes,
  type RespuestaAjustes,
  type RespuestaLotesDisponibles,
  type TipoAjuste,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { siguienteNumero } from '../productos/numeracion.js';
import { exigirStockLibre } from './reservas.js';
import { bloquearProductos, mover, obtenerLote, type TipoMovimiento } from './stock.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');

/** Un ajuste con mil líneas mueve mil lotes: necesita más que el tiempo normal. */
const TIEMPO_MAXIMO = 60_000;

/** Movimiento del kardex que deja cada tipo de ajuste. */
const MOVIMIENTO: Readonly<Record<TipoAjuste, TipoMovimiento>> = {
  inventario_inicial: 'inventario_inicial',
  entrada: 'ajuste_entrada',
  salida: 'ajuste_salida',
  merma: 'merma',
};

const CAMPOS = {
  id: true,
  correlativo: true,
  tipo: true,
  almacen: { select: { id: true, nombre: true } },
  fecha: true,
  motivo: true,
  costoTotal: true,
  creadoPor: { select: { id: true, nombre: true } },
  creadoEn: true,
  lineas: {
    select: {
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      cantidad: true,
      costoUnitario: true,
      costoTotal: true,
      lote: { select: { codigo: true, vencimiento: true } },
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.AjusteSelect;

type Fila = Prisma.AjusteGetPayload<{ select: typeof CAMPOS }>;

/** El ajuste para la pantalla. Sin permiso de costos, los costos van en null. */
function aAjuste(fila: Fila, verCostos: boolean): Ajuste {
  const costo = <T>(valor: T) => (verCostos ? valor : null);
  return {
    id: fila.id,
    numero: numeroAjuste(fila.correlativo),
    tipo: fila.tipo as TipoAjuste,
    almacen: fila.almacen,
    fecha: dia(fila.fecha),
    motivo: fila.motivo,
    lineas: fila.lineas.map((linea) => ({
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidad: linea.unidad as Unidad,
      cantidad: texto(linea.cantidad),
      lote: linea.lote.codigo,
      vencimiento: linea.lote.vencimiento ? dia(linea.lote.vencimiento) : null,
      costoUnitario: costo(linea.costoUnitario.toFixed(4)),
      costoTotal: costo(linea.costoTotal.toFixed(2)),
    })),
    costoTotal: costo(fila.costoTotal.toFixed(2)),
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
  };
}

/** Cómo queda el ajuste en la auditoría, en textos. */
function fotoAuditoria(ajuste: Ajuste, costoTotal: string) {
  const signo = esEntrada(ajuste.tipo) ? '+' : '-';
  return {
    numero: ajuste.numero,
    tipo: ETIQUETAS_TIPOS_AJUSTE[ajuste.tipo],
    almacen: ajuste.almacen.nombre,
    motivo: ajuste.motivo,
    lineas: ajuste.lineas
      .map(
        (l) =>
          `${l.codigo} ${l.descripcion}: ${signo}${formatearCantidad(l.cantidad)} ${l.unidad}, lote ${l.lote}` +
          (l.vencimiento ? ` (vence ${diaPeru(l.vencimiento)})` : ''),
      )
      .join('; '),
    costoTotal: `S/ ${formatearCantidad(costoTotal)}`,
  };
}

@Injectable()
export class AjustesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroAjustes): Promise<RespuestaAjustes> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    const where: Prisma.AjusteWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.tipo ? { tipo: filtro.tipo } : {}),
      ...(filtro.almacenId ? { almacenId: filtro.almacenId } : {}),
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.ajuste.count({ where }),
        tx.ajuste.findMany({
          where,
          select: {
            id: true,
            correlativo: true,
            tipo: true,
            almacen: { select: { id: true, nombre: true } },
            fecha: true,
            motivo: true,
            costoTotal: true,
            creadoPor: { select: { id: true, nombre: true } },
            lineas: { select: { productoId: true } },
          },
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * AJUSTES_POR_PAGINA,
          take: AJUSTES_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): AjusteResumen => ({
          id: fila.id,
          numero: numeroAjuste(fila.correlativo),
          tipo: fila.tipo as TipoAjuste,
          almacen: fila.almacen,
          fecha: dia(fila.fecha),
          motivo: fila.motivo,
          costoTotal: verCostos ? fila.costoTotal.toFixed(2) : null,
          creadoPor: fila.creadoPor,
          productos: new Set(fila.lineas.map((l) => l.productoId)).size,
        })),
        total,
        pagina: filtro.pagina,
        porPagina: AJUSTES_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Ajuste> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(contexto, async (tx) => aAjuste(await this.buscar(tx, id), verCostos));
  }

  /** Lotes de un producto con stock en un almacén, por orden de ingreso (el primero sale primero). */
  async lotesDisponibles(
    sesion: SesionValidada,
    consulta: ConsultaLotesDisponibles,
  ): Promise<RespuestaLotesDisponibles> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      await this.buscarAlmacen(tx, consulta.almacenId);
      const producto = await tx.producto.findUnique({
        where: { id: consulta.productoId },
        select: { unidadBase: true },
      });
      if (!producto) throw new NotFoundException('Ese producto no existe en esta empresa');
      const filas = await tx.existencia.findMany({
        where: {
          empresaId: contexto.empresaId,
          almacenId: consulta.almacenId,
          productoId: consulta.productoId,
          cantidad: { gt: 0 },
        },
        select: {
          cantidad: true,
          ingresadoEn: true,
          lote: { select: { codigo: true, vencimiento: true } },
        },
        orderBy: [{ ingresadoEn: 'asc' }, { lote: { codigo: 'asc' } }],
      });
      return {
        unidad: producto.unidadBase as Unidad,
        lotes: filas.map((fila) => ({
          lote: fila.lote.codigo,
          vencimiento: fila.lote.vencimiento ? dia(fila.lote.vencimiento) : null,
          cantidad: texto(fila.cantidad),
          ingresadoEn: fila.ingresadoEn.toISOString(),
        })),
      };
    });
  }

  /**
   * Registra un ajuste: cada línea suma o resta stock de un lote y deja su movimiento en
   * el kardex. Todo o nada. Las entradas recalculan el costo promedio; las salidas salen
   * al promedio y no lo cambian. El mismo `idSolicitud` repetido devuelve el mismo ajuste.
   */
  async crear(sesion: SesionValidada, datos: DatosAjuste): Promise<Ajuste> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    if (!verCostos && datos.lineas.some((l) => l.costoUnitario !== null)) {
      throw new ForbiddenException('No tienes permiso para registrar costos');
    }
    const entrada = esEntrada(datos.tipo);
    return this.bd.enEmpresa(
      contexto,
      async (tx) => {
        const repetido = await this.porSolicitud(tx, datos.idSolicitud);
        if (repetido) return aAjuste(repetido, verCostos);
        // Dos envíos iguales a la vez: el segundo espera al primero y devuelve su ajuste.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
        const mientras = await this.porSolicitud(tx, datos.idSolicitud);
        if (mientras) return aAjuste(mientras, verCostos);

        const almacen = await this.buscarAlmacen(tx, datos.almacenId);
        if (!almacen.activo) {
          throw new BadRequestException(
            `El almacén ${almacen.nombre} está desactivado: actívalo para ajustar su stock`,
          );
        }

        // 1. Productos de la empresa y cantidades en su unidad.
        const productos = new Map(
          (
            await tx.producto.findMany({
              where: { id: { in: [...new Set(datos.lineas.map((l) => l.productoId))] } },
              select: { id: true, codigo: true, nombre: true, unidadBase: true },
            })
          ).map((p) => [p.id, p]),
        );
        const armadas = datos.lineas.map((linea, i) => {
          const fila = `Línea ${String(i + 1)}`;
          const producto = productos.get(linea.productoId);
          if (!producto) {
            throw new BadRequestException(`${fila}: ese producto no existe en esta empresa`);
          }
          const unidad = producto.unidadBase as Unidad;
          const error = validarCantidadEnUnidad(linea.cantidad, unidad);
          if (error) throw new BadRequestException(`${fila}: ${error}`);
          return { fila, datos: linea, producto, unidad };
        });

        // 2. Bloquea los productos (en orden) antes de tocar lotes o stock.
        const costos = await bloquearProductos(
          tx,
          contexto.empresaId,
          armadas.map((a) => a.producto.id),
        );

        // 3. Lote y costo de cada línea. Una entrada sin costo entra al promedio de antes
        // del ajuste; una salida sale al promedio (que las salidas no cambian).
        const completas = [];
        for (const armada of armadas) {
          const { fila, producto } = armada;
          const promedio = costos.get(producto.id)?.costoPromedio ?? '0';
          let loteId: string;
          let costoUnitario: string;
          if (entrada) {
            const lote = await obtenerLote(
              tx,
              contexto.empresaId,
              producto.id,
              armada.datos.lote,
              armada.datos.vencimiento,
            );
            // En un lote que ya existe, el vencimiento vacío conserva el que tiene.
            if (
              armada.datos.vencimiento !== null &&
              lote.vencimiento !== armada.datos.vencimiento
            ) {
              throw new BadRequestException(
                `${fila}: el lote ${armada.datos.lote} de ${producto.codigo} ya existe ` +
                  (lote.vencimiento
                    ? `con vencimiento ${diaPeru(lote.vencimiento)}`
                    : 'sin vencimiento'),
              );
            }
            loteId = lote.id;
            if (armada.datos.costoUnitario !== null) {
              costoUnitario = armada.datos.costoUnitario;
            } else if (compararCantidades(promedio, '0') > 0) {
              costoUnitario = promedio;
            } else {
              throw new BadRequestException(
                `${fila}: escribe el costo de ${producto.codigo}, que todavía no tiene costo promedio`,
              );
            }
          } else {
            const lote = await tx.lote.findUnique({
              where: {
                empresaId_productoId_codigo: {
                  empresaId: contexto.empresaId,
                  productoId: producto.id,
                  codigo: armada.datos.lote,
                },
              },
              select: { id: true },
            });
            if (!lote) {
              throw new BadRequestException(
                `${fila}: ${producto.codigo} no tiene el lote ${armada.datos.lote}`,
              );
            }
            loteId = lote.id;
            costoUnitario = promedio;
          }
          completas.push({
            ...armada,
            loteId,
            costoUnitario,
            costoTotal: costoSalida(armada.datos.cantidad, costoUnitario),
          });
        }

        // Una salida no toma stock reservado por pedidos aprobados (la merma sí sale).
        if (datos.tipo === 'salida') {
          await exigirStockLibre(
            tx,
            almacen,
            completas.map((c) => ({
              productoId: c.producto.id,
              codigo: c.producto.codigo,
              unidad: c.unidad,
              loteId: c.loteId,
              cantidad: c.datos.cantidad,
            })),
          );
        }

        // 4. El ajuste, sus líneas y los movimientos del kardex.
        const correlativo = await siguienteNumero(tx, contexto.empresaId, 'ajuste');
        if (correlativo > NUMERO_AJUSTE_MAXIMO) {
          throw new BadRequestException('Se acabaron los números de ajustes');
        }
        const costoTotal = totales(
          completas.map((c) => c.costoTotal),
          '0',
        ).gravado;
        const { id } = await tx.ajuste.create({
          data: {
            empresaId: contexto.empresaId,
            correlativo,
            tipo: datos.tipo,
            almacenId: almacen.id,
            fecha: fecha(diaEnLima(new Date())),
            motivo: datos.motivo,
            costoTotal,
            idSolicitud: datos.idSolicitud,
            creadoPorId: contexto.usuarioId,
          },
          select: { id: true },
        });
        await tx.ajusteLinea.createMany({
          data: completas.map((c, i) => ({
            empresaId: contexto.empresaId,
            ajusteId: id,
            orden: i,
            productoId: c.producto.id,
            codigo: c.producto.codigo,
            descripcion: c.producto.nombre,
            unidad: c.unidad,
            cantidad: c.datos.cantidad,
            loteId: c.loteId,
            costoUnitario: c.costoUnitario,
            costoTotal: c.costoTotal,
          })),
        });
        for (const c of completas) {
          await mover(tx, contexto, costos, {
            tipo: MOVIMIENTO[datos.tipo],
            efecto: entrada ? 'ingreso' : 'salida',
            almacenId: almacen.id,
            productoId: c.producto.id,
            loteId: c.loteId,
            unidad: c.unidad,
            cantidad: entrada ? c.datos.cantidad : `-${c.datos.cantidad}`,
            costoUnitario: c.costoUnitario,
            ajusteId: id,
            motivo: datos.motivo,
            sinStock: (disponible) =>
              `${c.fila}: solo hay ${formatearCantidad(disponible)} ${c.unidad} del lote ${c.datos.lote} de ${c.producto.codigo} en ${almacen.nombre}`,
          });
        }

        const ajuste = aAjuste(await this.buscar(tx, id), true);
        await this.auditar(tx, contexto, id, fotoAuditoria(ajuste, costoTotal));
        return verCostos ? ajuste : aAjuste(await this.buscar(tx, id), false);
      },
      { tiempoMaximo: TIEMPO_MAXIMO },
    );
  }

  /** Número de ajuste o motivo. */
  private busqueda(busqueda: string): Prisma.AjusteWhereInput[] {
    const condiciones: Prisma.AjusteWhereInput[] = [
      { motivo: { contains: busqueda, mode: 'insensitive' } },
    ];
    const numero = /^(?:AJ-?)?0*(\d{1,8})$/i.exec(busqueda.trim());
    if (numero?.[1]) condiciones.push({ correlativo: Number(numero[1]) });
    return condiciones;
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'ajuste',
        entidadId: id,
        accion: 'registrar_ajuste',
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  private async buscarAlmacen(tx: Transaccion, id: string) {
    const almacen = await tx.almacen.findUnique({
      where: { id },
      select: { id: true, nombre: true, activo: true },
    });
    if (!almacen) throw new NotFoundException('Ese almacén no existe en esta empresa');
    return almacen;
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.ajuste.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Fila> {
    const fila = await tx.ajuste.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese ajuste no existe en esta empresa');
    return fila;
  }
}
