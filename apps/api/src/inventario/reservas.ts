import { ConflictException } from '@nestjs/common';
import {
  compararCantidades,
  diaEnLima,
  disponibleParaReservar,
  formatearCantidad,
  normalizarCantidad,
  restarCantidades,
  sumarPorProducto,
} from '@lotiva/shared';
import type { Transaccion } from '../base-datos/base-datos.service.js';

/**
 * Reservas de stock (paso 5a). Un pedido aprobado reserva lo que piden sus líneas en su
 * almacén, menos lo que ya salió por despacho (paso 5b). Lo que se puede reservar es el stock no vencido (un lote vencido no sale por
 * despacho) menos lo que ya reservan otros pedidos aprobados.
 *
 * Quien llama ya bloqueó los productos (`bloquearProductos`): así dos aprobaciones, o una
 * aprobación y una salida, no usan a la vez el mismo stock.
 */
export interface Disponibilidad {
  stockVigente: string;
  reservado: string;
  disponible: string;
}

export async function disponibilidad(
  tx: Transaccion,
  almacenId: string,
  productoIds: readonly string[],
  opciones: { sinPedido?: string } = {},
): Promise<Map<string, Disponibilidad>> {
  const ids = [...new Set(productoIds)];
  const hoy = new Date(`${diaEnLima(new Date())}T00:00:00Z`);
  const pedidosQueReservan = {
    almacenId,
    estado: 'aprobado',
    ...(opciones.sinPedido ? { id: { not: opciones.sinPedido } } : {}),
  };
  const [stock, reservas, despachadas] = await Promise.all([
    tx.existencia.groupBy({
      by: ['productoId'],
      where: {
        almacenId,
        productoId: { in: ids },
        lote: { OR: [{ vencimiento: null }, { vencimiento: { gte: hoy } }] },
      },
      _sum: { cantidad: true },
    }),
    tx.pedidoLinea.groupBy({
      by: ['productoId'],
      where: { productoId: { in: ids }, pedido: pedidosQueReservan },
      _sum: { cantidad: true },
    }),
    // Lo que ya salió por despacho de esos pedidos deja de estar reservado (paso 5b). Lo
    // preparado sigue reservado: todavía está en el almacén.
    tx.despachoLinea.groupBy({
      by: ['productoId'],
      where: {
        productoId: { in: ids },
        despacho: { estado: 'despachado', pedido: pedidosQueReservan },
      },
      _sum: { cantidad: true },
    }),
  ]);
  const texto = (valor: { toFixed(): string } | null | undefined) =>
    valor ? normalizarCantidad(valor.toFixed()) : '0';
  const stockPorProducto = new Map(stock.map((s) => [s.productoId, texto(s._sum.cantidad)]));
  const despachadoPorProducto = new Map(
    despachadas.map((d) => [d.productoId, texto(d._sum.cantidad)]),
  );
  const reservadoPorProducto = new Map(
    reservas.map((r) => [
      r.productoId,
      restarCantidades(texto(r._sum.cantidad), despachadoPorProducto.get(r.productoId) ?? '0'),
    ]),
  );
  return new Map(
    ids.map((id) => {
      const stockVigente = stockPorProducto.get(id) ?? '0';
      const reservado = reservadoPorProducto.get(id) ?? '0';
      return [
        id,
        { stockVigente, reservado, disponible: disponibleParaReservar(stockVigente, reservado) },
      ];
    }),
  );
}

/**
 * Una salida por ajuste o una transferencia no puede tomar stock reservado: de los lotes no
 * vencidos solo sale lo que está libre. La merma, el fraccionamiento y la anulación de una
 * recepción no se bloquean, porque registran algo que ya pasó.
 *
 * Quien llama ya bloqueó los productos.
 */
export async function exigirStockLibre(
  tx: Transaccion,
  almacen: { id: string; nombre: string },
  salidas: readonly {
    productoId: string;
    codigo: string;
    unidad: string;
    loteId: string;
    cantidad: string;
  }[],
): Promise<void> {
  const hoy = diaEnLima(new Date());
  const vencidos = new Set(
    (
      await tx.lote.findMany({
        where: {
          id: { in: [...new Set(salidas.map((s) => s.loteId))] },
          vencimiento: { lt: new Date(`${hoy}T00:00:00Z`) },
        },
        select: { id: true },
      })
    ).map((l) => l.id),
  );
  const vigentes = salidas.filter((s) => !vencidos.has(s.loteId));
  if (vigentes.length === 0) return;
  const pedidas = sumarPorProducto(vigentes);
  const libres = await disponibilidad(tx, almacen.id, [...pedidas.keys()]);
  for (const [productoId, cantidad] of pedidas) {
    const libre = libres.get(productoId);
    if (!libre || compararCantidades(libre.reservado, '0') === 0) continue;
    if (compararCantidades(cantidad, libre.disponible) > 0) {
      const salida = vigentes.find((s) => s.productoId === productoId);
      const unidad = salida?.unidad ?? '';
      throw new ConflictException(
        `De ${salida?.codigo ?? ''} quedan ${formatearCantidad(libre.disponible)} ${unidad} libres en ` +
          `${almacen.nombre}: ${formatearCantidad(libre.reservado)} ${unidad} están reservados para pedidos aprobados`,
      );
    }
  }
}
