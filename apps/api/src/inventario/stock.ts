import { BadRequestException, ConflictException } from '@nestjs/common';
import type { TipoMovimiento } from '@lotiva/shared';
import {
  compararCantidades,
  costoSalida,
  normalizarCantidad,
  promedioPonderado,
  promedioTrasRetiro,
  sumarCantidades,
  type Unidad,
} from '@lotiva/shared';
import type { ContextoSesion, Transaccion } from '../base-datos/base-datos.service.js';

/**
 * Único lugar que cambia el stock. Cada cambio deja un movimiento en el kardex, en la
 * misma transacción, con las filas bloqueadas (ver docs/decisiones/0013).
 *
 * Orden de bloqueo, siempre el mismo para no trabarse entre operaciones:
 * 1. el documento (orden, recepción…), 2. el costo de cada producto (por id),
 * 3. el stock de cada lote en su almacén.
 */

/** Tipos de movimiento del kardex. La base solo acepta estos. */
export type { TipoMovimiento };

/** Cómo afecta el movimiento al costo promedio del producto. */
export type EfectoCosto =
  /** Entra a su costo: recalcula el promedio ponderado. */
  | 'ingreso'
  /** Retira un ingreso anulado a su mismo costo: deshace su efecto en el promedio. */
  | 'retiro_ingreso'
  /** Sale al costo promedio: el promedio no cambia. */
  | 'salida'
  /** Pasa de un almacén a otro al costo promedio: el promedio no cambia. */
  | 'traslado';

export interface CostoBloqueado {
  cantidad: string;
  costoPromedio: string;
}

/** Bloquea (y crea si falta) la fila de costo de cada producto, en orden de id. */
export async function bloquearProductos(
  tx: Transaccion,
  empresaId: string,
  productoIds: readonly string[],
): Promise<Map<string, CostoBloqueado>> {
  const ids = [...new Set(productoIds)].sort();
  const costos = new Map<string, CostoBloqueado>();
  for (const productoId of ids) {
    await tx.$executeRaw`
      INSERT INTO lotiva.costos_productos (empresa_id, producto_id, cantidad, costo_promedio)
      VALUES (${empresaId}::uuid, ${productoId}::uuid, 0, 0)
      ON CONFLICT DO NOTHING`;
    const [fila] = await tx.$queryRaw<{ cantidad: string; costo_promedio: string }[]>`
      SELECT cantidad::text, costo_promedio::text FROM lotiva.costos_productos
       WHERE empresa_id = ${empresaId}::uuid AND producto_id = ${productoId}::uuid
         FOR UPDATE`;
    if (!fila) throw new Error('No se pudo bloquear el costo del producto');
    costos.set(productoId, {
      cantidad: normalizarCantidad(fila.cantidad),
      costoPromedio: fila.costo_promedio,
    });
  }
  return costos;
}

/** Bloquea (y crea si falta) el stock de un lote en un almacén. */
export async function bloquearExistencia(
  tx: Transaccion,
  empresaId: string,
  almacenId: string,
  productoId: string,
  loteId: string,
): Promise<{ id: string; cantidad: string }> {
  await tx.$executeRaw`
    INSERT INTO lotiva.existencias (empresa_id, almacen_id, producto_id, lote_id, cantidad)
    VALUES (${empresaId}::uuid, ${almacenId}::uuid, ${productoId}::uuid, ${loteId}::uuid, 0)
    ON CONFLICT (empresa_id, almacen_id, lote_id) DO NOTHING`;
  const [fila] = await tx.$queryRaw<{ id: string; cantidad: string }[]>`
    SELECT id::text, cantidad::text FROM lotiva.existencias
     WHERE empresa_id = ${empresaId}::uuid AND almacen_id = ${almacenId}::uuid
       AND lote_id = ${loteId}::uuid
       FOR UPDATE`;
  if (!fila) throw new Error('No se pudo bloquear el stock del lote');
  return { id: fila.id, cantidad: normalizarCantidad(fila.cantidad) };
}

/**
 * Bloquea el stock de varios lotes en orden (almacén y lote), antes de moverlos. Una
 * operación que toca dos almacenes a la vez (una transferencia) lo necesita: si no, dos
 * transferencias en sentidos contrarios podrían esperarse una a otra para siempre.
 */
export async function bloquearExistencias(
  tx: Transaccion,
  empresaId: string,
  filas: readonly { almacenId: string; productoId: string; loteId: string }[],
): Promise<void> {
  const unicas = new Map(filas.map((f) => [`${f.almacenId}:${f.loteId}`, f]));
  for (const clave of [...unicas.keys()].sort()) {
    const fila = unicas.get(clave);
    if (fila) await bloquearExistencia(tx, empresaId, fila.almacenId, fila.productoId, fila.loteId);
  }
}

export interface Movimiento {
  tipo: TipoMovimiento;
  efecto: EfectoCosto;
  almacenId: string;
  productoId: string;
  loteId: string;
  unidad: Unidad;
  /** En la unidad base; positiva entra, negativa sale. */
  cantidad: string;
  /** Soles por unidad base. */
  costoUnitario: string;
  recepcionId?: string;
  ajusteId?: string;
  transferenciaId?: string;
  fraccionamientoId?: string;
  despachoId?: string;
  motivo?: string;
  /** Mensaje si el lote no tiene stock suficiente, con lo que hay. */
  sinStock?: (disponible: string) => string;
}

/**
 * Aplica un movimiento: cambia el stock del lote y del producto, recalcula el costo
 * promedio y guarda el movimiento con los saldos que deja. `costos` debe venir de
 * `bloquearProductos` en esta misma transacción; se actualiza en memoria.
 */
export async function mover(
  tx: Transaccion,
  contexto: ContextoSesion,
  costos: Map<string, CostoBloqueado>,
  movimiento: Movimiento,
): Promise<void> {
  const costo = costos.get(movimiento.productoId);
  if (!costo) throw new Error('El costo del producto no está bloqueado');
  const existencia = await bloquearExistencia(
    tx,
    contexto.empresaId,
    movimiento.almacenId,
    movimiento.productoId,
    movimiento.loteId,
  );
  const saldoLote = sumarCantidades(existencia.cantidad, movimiento.cantidad);
  if (compararCantidades(saldoLote, '0') < 0) {
    throw new ConflictException(
      movimiento.sinStock?.(existencia.cantidad) ?? 'No hay stock suficiente en el lote',
    );
  }
  const saldoProducto = sumarCantidades(costo.cantidad, movimiento.cantidad);
  if (compararCantidades(saldoProducto, '0') < 0) {
    throw new Error('El stock del producto quedaría negativo');
  }
  const absoluta = movimiento.cantidad.replace(/^-/, '');
  const entra = !movimiento.cantidad.startsWith('-');
  const costoPromedio =
    movimiento.efecto === 'ingreso'
      ? promedioPonderado(costo.cantidad, costo.costoPromedio, absoluta, movimiento.costoUnitario)
      : movimiento.efecto === 'retiro_ingreso'
        ? promedioTrasRetiro(
            costo.cantidad,
            costo.costoPromedio,
            absoluta,
            movimiento.costoUnitario,
          )
        : costo.costoPromedio;
  const total = costoSalida(absoluta, movimiento.costoUnitario);

  await tx.existencia.update({
    where: { id: existencia.id },
    data: { cantidad: saldoLote },
    select: { id: true },
  });
  await tx.costoProducto.update({
    where: {
      empresaId_productoId: { empresaId: contexto.empresaId, productoId: movimiento.productoId },
    },
    data: { cantidad: saldoProducto, costoPromedio },
    select: { productoId: true },
  });
  await tx.movimiento.create({
    data: {
      empresaId: contexto.empresaId,
      tipo: movimiento.tipo,
      almacenId: movimiento.almacenId,
      productoId: movimiento.productoId,
      loteId: movimiento.loteId,
      unidad: movimiento.unidad,
      cantidad: movimiento.cantidad,
      costoUnitario: movimiento.costoUnitario,
      costoTotal: entra ? total : `-${total}`,
      saldoLote,
      saldoProducto,
      costoPromedio,
      recepcionId: movimiento.recepcionId ?? null,
      ajusteId: movimiento.ajusteId ?? null,
      transferenciaId: movimiento.transferenciaId ?? null,
      fraccionamientoId: movimiento.fraccionamientoId ?? null,
      despachoId: movimiento.despachoId ?? null,
      usuarioId: contexto.usuarioId,
      motivo: movimiento.motivo ?? null,
    },
    select: { id: true },
  });
  costos.set(movimiento.productoId, { cantidad: saldoProducto, costoPromedio });
}

/**
 * Busca o crea el lote de un producto. Devuelve su id y vencimiento ("AAAA-MM-DD" o null).
 * Si la empresa pide vencimiento en todo ingreso (paso 5b), un lote sin vencimiento no entra.
 * Si dos operaciones lo crean a la vez, ambas reciben el mismo.
 */
export async function obtenerLote(
  tx: Transaccion,
  empresaId: string,
  productoId: string,
  codigo: string,
  vencimiento: string | null,
): Promise<{ id: string; vencimiento: string | null }> {
  await tx.$executeRaw`
    INSERT INTO lotiva.lotes (empresa_id, producto_id, codigo, vencimiento)
    VALUES (${empresaId}::uuid, ${productoId}::uuid, ${codigo}, ${vencimiento}::date)
    ON CONFLICT (empresa_id, producto_id, codigo) DO NOTHING`;
  const [fila] = await tx.$queryRaw<{ id: string; vencimiento: string | null }[]>`
    SELECT id::text, vencimiento::text FROM lotiva.lotes
     WHERE empresa_id = ${empresaId}::uuid AND producto_id = ${productoId}::uuid
       AND codigo = ${codigo}`;
  if (!fila) throw new Error('No se pudo obtener el lote');
  if (fila.vencimiento === null) {
    const [empresa] = await tx.$queryRaw<{ obligatorio: boolean }[]>`
      SELECT vencimiento_obligatorio AS obligatorio FROM lotiva.empresas
       WHERE id = ${empresaId}::uuid`;
    if (empresa?.obligatorio) {
      throw new BadRequestException(
        `Falta el vencimiento del lote ${codigo}: la empresa lo pide en todo ingreso de stock`,
      );
    }
  }
  return fila;
}
