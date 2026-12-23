import {
  ESTADOS_ANULABLES,
  ESTADOS_EDITABLES,
  type Proforma,
  type RespuestaSesion,
} from '@lotiva/shared';

// Solo deciden qué botones se muestran: la API vuelve a revisar todo al guardar.

function esDuenaOPuedeEditarOtras(sesion: RespuestaSesion, proforma: Proforma): boolean {
  if (!sesion.permisos.includes('proformas.crear')) return false;
  return proforma.vendedor.id === sesion.usuario.id || sesion.permisos.includes('proformas.editar');
}

export function puedeEditarProforma(sesion: RespuestaSesion, proforma: Proforma): boolean {
  return ESTADOS_EDITABLES.includes(proforma.estado) && esDuenaOPuedeEditarOtras(sesion, proforma);
}

/** Emitir: es un borrador propio, o de otro con "proformas.editar". Sin aprobación previa. */
export function puedeEmitirProforma(sesion: RespuestaSesion, proforma: Proforma): boolean {
  return proforma.estado === 'borrador' && esDuenaOPuedeEditarOtras(sesion, proforma);
}

export function puedeAnularProforma(sesion: RespuestaSesion, proforma: Proforma): boolean {
  return (
    ESTADOS_ANULABLES.includes(proforma.estado) && sesion.permisos.includes('proformas.anular')
  );
}
