import { ESTADOS_EDITABLES, type Proforma, type RespuestaSesion } from '@lotiva/shared';

/**
 * Si se ofrece "Editar". Solo para mostrar el botón: la API vuelve a revisar
 * el permiso, el dueño y el estado al guardar.
 */
export function puedeEditarProforma(sesion: RespuestaSesion, proforma: Proforma): boolean {
  if (!ESTADOS_EDITABLES.includes(proforma.estado)) return false;
  if (!sesion.permisos.includes('proformas.crear')) return false;
  return proforma.vendedor.id === sesion.usuario.id || sesion.permisos.includes('proformas.editar');
}
