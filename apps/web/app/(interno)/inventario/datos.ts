import { respuestaAlmacenesSchema, type Almacen } from '@lotiva/shared';
import { llamarApi } from '@/lib/api';

/** Almacenes para el filtro; null si la persona no puede listarlos (el filtro no aparece). */
export async function almacenesParaFiltro(): Promise<Almacen[] | null> {
  const respuesta = await llamarApi('/almacenes');
  return respuesta.estado === 200 ? respuestaAlmacenesSchema.parse(respuesta.cuerpo) : null;
}

/** Consulta para la API con los filtros que tienen valor. */
export function consulta(valores: Record<string, string | undefined>): string {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(valores)) {
    if (valor) parametros.set(clave, valor);
  }
  return parametros.toString();
}
