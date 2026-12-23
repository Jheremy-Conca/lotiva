/** Solo los campos que cambiaron, antes y después. Para la auditoría. */
export function diferencias<T extends Record<string, unknown>>(
  antes: T,
  despues: T,
): [Partial<T>, Partial<T>] {
  const anterior: Partial<T> = {};
  const nuevo: Partial<T> = {};
  for (const clave of Object.keys(antes) as (keyof T)[]) {
    if (antes[clave] !== despues[clave]) {
      anterior[clave] = antes[clave];
      nuevo[clave] = despues[clave];
    }
  }
  return [anterior, nuevo];
}
