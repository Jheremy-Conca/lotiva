import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  NUMERO_TRANSFERENCIA_MAXIMO,
  TRANSFERENCIAS_POR_PAGINA,
  diaEnLima,
  formatearCantidad,
  normalizarCantidad,
  numeroTransferencia,
  validarCantidadEnUnidad,
  type DatosTransferencia,
  type FiltroTransferencias,
  type RespuestaTransferencias,
  type Transferencia,
  type TransferenciaResumen,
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
import { bloquearExistencias, bloquearProductos, mover } from './stock.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');

/** Mil líneas son dos mil movimientos: necesita más que el tiempo normal. */
const TIEMPO_MAXIMO = 60_000;

const ALMACEN = { select: { id: true, nombre: true } } as const;

const CAMPOS = {
  id: true,
  correlativo: true,
  origen: ALMACEN,
  destino: ALMACEN,
  fecha: true,
  nota: true,
  creadoPor: { select: { id: true, nombre: true } },
  creadoEn: true,
  lineas: {
    select: {
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      cantidad: true,
      lote: { select: { codigo: true, vencimiento: true } },
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.TransferenciaSelect;

type Fila = Prisma.TransferenciaGetPayload<{ select: typeof CAMPOS }>;

function aTransferencia(fila: Fila): Transferencia {
  return {
    id: fila.id,
    numero: numeroTransferencia(fila.correlativo),
    origen: fila.origen,
    destino: fila.destino,
    fecha: dia(fila.fecha),
    nota: fila.nota,
    lineas: fila.lineas.map((linea) => ({
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidad: linea.unidad as Unidad,
      cantidad: texto(linea.cantidad),
      lote: linea.lote.codigo,
      vencimiento: linea.lote.vencimiento ? dia(linea.lote.vencimiento) : null,
    })),
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
  };
}

/** Cómo queda la transferencia en la auditoría, en textos. */
function fotoAuditoria(transferencia: Transferencia) {
  return {
    numero: transferencia.numero,
    origen: transferencia.origen.nombre,
    destino: transferencia.destino.nombre,
    nota: transferencia.nota,
    lineas: transferencia.lineas
      .map(
        (l) =>
          `${l.codigo} ${l.descripcion}: ${formatearCantidad(l.cantidad)} ${l.unidad}, lote ${l.lote}` +
          (l.vencimiento ? ` (vence ${diaPeru(l.vencimiento)})` : ''),
      )
      .join('; '),
  };
}

@Injectable()
export class TransferenciasService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(
    sesion: SesionValidada,
    filtro: FiltroTransferencias,
  ): Promise<RespuestaTransferencias> {
    const contexto = contextoEmpresa(sesion);
    const where: Prisma.TransferenciaWhereInput = {
      empresaId: contexto.empresaId,
      AND: [
        ...(filtro.almacenId
          ? [{ OR: [{ origenId: filtro.almacenId }, { destinoId: filtro.almacenId }] }]
          : []),
        ...(filtro.busqueda ? [{ OR: this.busqueda(filtro.busqueda) }] : []),
      ],
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.transferencia.count({ where }),
        tx.transferencia.findMany({
          where,
          select: {
            id: true,
            correlativo: true,
            origen: ALMACEN,
            destino: ALMACEN,
            fecha: true,
            nota: true,
            creadoPor: { select: { id: true, nombre: true } },
            lineas: { select: { productoId: true } },
          },
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * TRANSFERENCIAS_POR_PAGINA,
          take: TRANSFERENCIAS_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): TransferenciaResumen => ({
          id: fila.id,
          numero: numeroTransferencia(fila.correlativo),
          origen: fila.origen,
          destino: fila.destino,
          fecha: dia(fila.fecha),
          nota: fila.nota,
          creadoPor: fila.creadoPor,
          productos: new Set(fila.lineas.map((l) => l.productoId)).size,
        })),
        total,
        pagina: filtro.pagina,
        porPagina: TRANSFERENCIAS_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Transferencia> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aTransferencia(await this.buscar(tx, id)));
  }

  /**
   * Registra una transferencia: cada línea saca stock de un lote en el origen y lo pone en
   * el mismo lote en el destino, al costo promedio (que no cambia). Todo o nada. El mismo
   * `idSolicitud` repetido devuelve la misma transferencia.
   */
  async crear(sesion: SesionValidada, datos: DatosTransferencia): Promise<Transferencia> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(
      contexto,
      async (tx) => {
        const repetida = await this.porSolicitud(tx, datos.idSolicitud);
        if (repetida) return aTransferencia(repetida);
        // Dos envíos iguales a la vez: el segundo espera al primero y devuelve el suyo.
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
        const mientras = await this.porSolicitud(tx, datos.idSolicitud);
        if (mientras) return aTransferencia(mientras);

        const origen = await this.buscarAlmacen(tx, datos.origenId);
        const destino = await this.buscarAlmacen(tx, datos.destinoId);
        for (const almacen of [origen, destino]) {
          if (!almacen.activo) {
            throw new BadRequestException(
              `El almacén ${almacen.nombre} está desactivado: actívalo para transferir`,
            );
          }
        }

        // 1. Productos de la empresa, cantidades en su unidad y lotes que existan.
        const productos = new Map(
          (
            await tx.producto.findMany({
              where: { id: { in: [...new Set(datos.lineas.map((l) => l.productoId))] } },
              select: { id: true, codigo: true, nombre: true, unidadBase: true },
            })
          ).map((p) => [p.id, p]),
        );
        const lineas = [];
        for (const [i, linea] of datos.lineas.entries()) {
          const fila = `Línea ${String(i + 1)}`;
          const producto = productos.get(linea.productoId);
          if (!producto) {
            throw new BadRequestException(`${fila}: ese producto no existe en esta empresa`);
          }
          const unidad = producto.unidadBase as Unidad;
          const error = validarCantidadEnUnidad(linea.cantidad, unidad);
          if (error) throw new BadRequestException(`${fila}: ${error}`);
          const lote = await tx.lote.findUnique({
            where: {
              empresaId_productoId_codigo: {
                empresaId: contexto.empresaId,
                productoId: producto.id,
                codigo: linea.lote,
              },
            },
            select: { id: true },
          });
          if (!lote) {
            throw new BadRequestException(
              `${fila}: ${producto.codigo} no tiene el lote ${linea.lote}`,
            );
          }
          lineas.push({ fila, datos: linea, producto, unidad, loteId: lote.id });
        }

        // 2. Bloquea los productos y luego el stock de cada lote en los dos almacenes,
        // siempre en el mismo orden.
        const costos = await bloquearProductos(
          tx,
          contexto.empresaId,
          lineas.map((l) => l.producto.id),
        );
        await bloquearExistencias(
          tx,
          contexto.empresaId,
          lineas.flatMap((l) =>
            [origen.id, destino.id].map((almacenId) => ({
              almacenId,
              productoId: l.producto.id,
              loteId: l.loteId,
            })),
          ),
        );

        // Lo reservado por pedidos aprobados en el origen no se transfiere.
        await exigirStockLibre(
          tx,
          origen,
          lineas.map((l) => ({
            productoId: l.producto.id,
            codigo: l.producto.codigo,
            unidad: l.unidad,
            loteId: l.loteId,
            cantidad: l.datos.cantidad,
          })),
        );

        // 3. La transferencia, sus líneas y dos movimientos por línea.
        const correlativo = await siguienteNumero(tx, contexto.empresaId, 'transferencia');
        if (correlativo > NUMERO_TRANSFERENCIA_MAXIMO) {
          throw new BadRequestException('Se acabaron los números de transferencias');
        }
        const { id } = await tx.transferencia.create({
          data: {
            empresaId: contexto.empresaId,
            correlativo,
            origenId: origen.id,
            destinoId: destino.id,
            fecha: fecha(diaEnLima(new Date())),
            nota: datos.nota,
            idSolicitud: datos.idSolicitud,
            creadoPorId: contexto.usuarioId,
          },
          select: { id: true },
        });
        await tx.transferenciaLinea.createMany({
          data: lineas.map((l, i) => ({
            empresaId: contexto.empresaId,
            transferenciaId: id,
            orden: i,
            productoId: l.producto.id,
            codigo: l.producto.codigo,
            descripcion: l.producto.nombre,
            unidad: l.unidad,
            cantidad: l.datos.cantidad,
            loteId: l.loteId,
          })),
        });
        for (const l of lineas) {
          const costoUnitario = costos.get(l.producto.id)?.costoPromedio ?? '0';
          const comun = {
            efecto: 'traslado',
            productoId: l.producto.id,
            loteId: l.loteId,
            unidad: l.unidad,
            costoUnitario,
            transferenciaId: id,
            ...(datos.nota ? { motivo: datos.nota } : {}),
          } as const;
          await mover(tx, contexto, costos, {
            ...comun,
            tipo: 'transferencia_salida',
            almacenId: origen.id,
            cantidad: `-${l.datos.cantidad}`,
            sinStock: (disponible) =>
              `${l.fila}: solo hay ${formatearCantidad(disponible)} ${l.unidad} del lote ${l.datos.lote} de ${l.producto.codigo} en ${origen.nombre}`,
          });
          await mover(tx, contexto, costos, {
            ...comun,
            tipo: 'transferencia_entrada',
            almacenId: destino.id,
            cantidad: l.datos.cantidad,
          });
        }

        const transferencia = aTransferencia(await this.buscar(tx, id));
        await this.auditar(tx, contexto, id, fotoAuditoria(transferencia));
        return transferencia;
      },
      { tiempoMaximo: TIEMPO_MAXIMO },
    );
  }

  /** Número de transferencia o nota. */
  private busqueda(busqueda: string): Prisma.TransferenciaWhereInput[] {
    const condiciones: Prisma.TransferenciaWhereInput[] = [
      { nota: { contains: busqueda, mode: 'insensitive' } },
    ];
    const numero = /^(?:TR-?)?0*(\d{1,8})$/i.exec(busqueda.trim());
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
        entidad: 'transferencia',
        entidadId: id,
        accion: 'registrar_transferencia',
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
    return tx.transferencia.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Fila> {
    const fila = await tx.transferencia.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Esa transferencia no existe en esta empresa');
    return fila;
  }
}
