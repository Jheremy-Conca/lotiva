import type { Transaccion } from '../base-datos/base-datos.service.js';

/**
 * Toma el siguiente número de una serie de la empresa y lo aumenta. La fila queda
 * bloqueada hasta que termine la transacción: dos operaciones simultáneas no
 * reciben el mismo número, y si la operación falla el número no se pierde.
 */
export async function siguienteNumero(
  tx: Transaccion,
  empresaId: string,
  tipo:
    | 'producto'
    | 'orden_compra'
    | 'recepcion'
    | 'ajuste'
    | 'transferencia'
    | 'fraccionamiento'
    | 'pedido'
    | 'despacho'
    | `proforma:${string}`,
): Promise<number> {
  return reservarNumeros(tx, empresaId, tipo, 1);
}

/**
 * Reserva `cantidad` números seguidos de la serie y devuelve el primero. Sirve
 * para importar muchos registros a la vez con las mismas garantías.
 */
export async function reservarNumeros(
  tx: Transaccion,
  empresaId: string,
  tipo:
    | 'producto'
    | 'orden_compra'
    | 'recepcion'
    | 'ajuste'
    | 'transferencia'
    | 'fraccionamiento'
    | 'pedido'
    | 'despacho'
    | `proforma:${string}`,
  cantidad: number,
): Promise<number> {
  if (!Number.isInteger(cantidad) || cantidad < 1) throw new Error('Cantidad de números no válida');
  const [fila] = await tx.$queryRaw<{ numero: number }[]>`
    INSERT INTO lotiva.numeraciones (empresa_id, tipo, siguiente)
    VALUES (${empresaId}::uuid, ${tipo}, ${cantidad + 1})
    ON CONFLICT (empresa_id, tipo)
      DO UPDATE SET siguiente = numeraciones.siguiente + ${cantidad}
    RETURNING siguiente - ${cantidad}::int AS numero`;
  if (!fila) throw new Error('No se pudo obtener el siguiente número');
  return fila.numero;
}
