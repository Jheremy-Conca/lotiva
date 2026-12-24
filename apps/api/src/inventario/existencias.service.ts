import { Inject, Injectable } from '@nestjs/common';
import {
  LOTES_POR_PAGINA,
  STOCK_POR_PAGINA,
  costoSalida,
  diaEnLima,
  diasParaVencer,
  estadoVencimiento,
  normalizarCantidad,
  rangoVencimiento,
  sumarCantidades,
  type FiltroLotes,
  type FiltroStock,
  type RespuestaDisponible,
  type RespuestaLotes,
  type RespuestaStock,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { disponibilidad } from './reservas.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);

/** Consultas de stock (paso 4f). Solo leen; el stock lo cambia `mover` en stock.ts. */
@Injectable()
export class ExistenciasService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Productos con stock, por código, con el detalle por almacén y (si se ven) costos. */
  async stock(sesion: SesionValidada, filtro: FiltroStock): Promise<RespuestaStock> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    const conStock: Prisma.ExistenciaWhereInput = {
      cantidad: { gt: 0 },
      ...(filtro.almacenId ? { almacenId: filtro.almacenId } : {}),
    };
    const where: Prisma.ProductoWhereInput = {
      empresaId: contexto.empresaId,
      existencias: { some: conStock },
      ...(filtro.busqueda
        ? {
            OR: [
              { codigo: { contains: filtro.busqueda, mode: 'insensitive' } },
              { nombre: { contains: filtro.busqueda, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, productos] = await Promise.all([
        tx.producto.count({ where }),
        tx.producto.findMany({
          where,
          select: { id: true, codigo: true, nombre: true, unidadBase: true },
          orderBy: { codigo: 'asc' },
          skip: (filtro.pagina - 1) * STOCK_POR_PAGINA,
          take: STOCK_POR_PAGINA,
        }),
      ]);
      const ids = productos.map((p) => p.id);
      const [sumas, costos] = await Promise.all([
        tx.existencia.groupBy({
          by: ['productoId', 'almacenId'],
          where: { ...conStock, productoId: { in: ids } },
          _sum: { cantidad: true },
        }),
        verCostos
          ? tx.costoProducto.findMany({
              where: { productoId: { in: ids } },
              select: { productoId: true, costoPromedio: true },
            })
          : [],
      ]);
      const almacenes = new Map(
        (
          await tx.almacen.findMany({
            where: { id: { in: [...new Set(sumas.map((s) => s.almacenId))] } },
            select: { id: true, nombre: true },
          })
        ).map((a) => [a.id, a]),
      );
      const promedios = new Map(costos.map((c) => [c.productoId, c.costoPromedio.toFixed(4)]));
      return {
        elementos: productos.map((producto) => {
          const porAlmacen = sumas
            .filter((s) => s.productoId === producto.id)
            .map((s) => ({
              id: s.almacenId,
              nombre: almacenes.get(s.almacenId)?.nombre ?? '',
              cantidad: s._sum.cantidad ? texto(s._sum.cantidad) : '0',
            }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
          const cantidad = porAlmacen.reduce((suma, a) => sumarCantidades(suma, a.cantidad), '0');
          const costoPromedio = promedios.get(producto.id) ?? null;
          return {
            producto: {
              id: producto.id,
              codigo: producto.codigo,
              descripcion: producto.nombre,
              unidad: producto.unidadBase as Unidad,
            },
            cantidad,
            almacenes: porAlmacen,
            costoPromedio,
            valor: costoPromedio === null ? null : costoSalida(cantidad, costoPromedio),
          };
        }),
        total,
        pagina: filtro.pagina,
        porPagina: STOCK_POR_PAGINA,
      };
    });
  }

  /**
   * Lo que se puede vender de cada producto: stock no vencido menos lo reservado por pedidos
   * aprobados, sumado en los almacenes activos. Es informativo: la proforma no reserva.
   */
  async disponible(
    sesion: SesionValidada,
    productoIds: readonly string[],
  ): Promise<RespuestaDisponible> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const almacenes = await tx.almacen.findMany({
        where: { empresaId: contexto.empresaId, activo: true },
        select: { id: true },
      });
      const total = new Map<string, string>(productoIds.map((id) => [id, '0']));
      for (const almacen of almacenes) {
        const porProducto = await disponibilidad(tx, almacen.id, productoIds);
        for (const [id, valor] of porProducto) {
          total.set(id, sumarCantidades(total.get(id) ?? '0', valor.disponible));
        }
      }
      return Object.fromEntries(total);
    });
  }

  /** Lotes con stock por almacén, del que vence primero al último (sin fecha al final). */
  async lotes(sesion: SesionValidada, filtro: FiltroLotes): Promise<RespuestaLotes> {
    const contexto = contextoEmpresa(sesion);
    const hoy = diaEnLima(new Date());
    const rango = filtro.vence ? rangoVencimiento(filtro.vence, hoy) : null;
    const busqueda = filtro.busqueda;
    const where: Prisma.ExistenciaWhereInput = {
      empresaId: contexto.empresaId,
      cantidad: { gt: 0 },
      ...(filtro.almacenId ? { almacenId: filtro.almacenId } : {}),
      ...(rango
        ? {
            lote: {
              vencimiento: {
                ...(rango.desde ? { gte: fecha(rango.desde) } : {}),
                lte: fecha(rango.hasta),
              },
            },
          }
        : {}),
      ...(busqueda
        ? {
            OR: [
              { producto: { codigo: { contains: busqueda, mode: 'insensitive' } } },
              { producto: { nombre: { contains: busqueda, mode: 'insensitive' } } },
              { lote: { codigo: busqueda.toUpperCase() } },
            ],
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.existencia.count({ where }),
        tx.existencia.findMany({
          where,
          select: {
            cantidad: true,
            ingresadoEn: true,
            almacen: { select: { id: true, nombre: true } },
            producto: { select: { id: true, codigo: true, nombre: true, unidadBase: true } },
            lote: { select: { codigo: true, vencimiento: true } },
          },
          orderBy: [
            { lote: { vencimiento: { sort: 'asc', nulls: 'last' } } },
            { producto: { codigo: 'asc' } },
            { lote: { codigo: 'asc' } },
            { almacen: { nombre: 'asc' } },
          ],
          skip: (filtro.pagina - 1) * LOTES_POR_PAGINA,
          take: LOTES_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila) => {
          const vencimiento = fila.lote.vencimiento ? dia(fila.lote.vencimiento) : null;
          return {
            producto: {
              id: fila.producto.id,
              codigo: fila.producto.codigo,
              descripcion: fila.producto.nombre,
              unidad: fila.producto.unidadBase as Unidad,
            },
            lote: fila.lote.codigo,
            vencimiento,
            dias: vencimiento ? diasParaVencer(vencimiento, hoy) : null,
            estado: estadoVencimiento(vencimiento, hoy),
            almacen: fila.almacen,
            cantidad: texto(fila.cantidad),
            ingresadoEn: fila.ingresadoEn.toISOString(),
          };
        }),
        total,
        pagina: filtro.pagina,
        porPagina: LOTES_POR_PAGINA,
      };
    });
  }
}
