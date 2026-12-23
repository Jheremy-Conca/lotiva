import type { Transaccion } from '../base-datos/base-datos.service.js';

/**
 * Toma el siguiente número de una serie de la empresa y lo aumenta. La fila queda
 * bloqueada hasta que termine la transacción: dos operaciones simultáneas no
 * reciben el mismo número, y si la operación falla el número no se pierde.
 */
export async function siguienteNumero(
  tx: Transaccion,
  empresaId: string,
  tipo: 'producto',
): Promise<number> {
  const [fila] = await tx.$queryRaw<{ numero: number }[]>`
    INSERT INTO lotiva.numeraciones (empresa_id, tipo, siguiente)
    VALUES (${empresaId}::uuid, ${tipo}, 2)
    ON CONFLICT (empresa_id, tipo)
      DO UPDATE SET siguiente = numeraciones.siguiente + 1
    RETURNING siguiente - 1 AS numero`;
  if (!fila) throw new Error('No se pudo obtener el siguiente número');
  return fila.numero;
}
