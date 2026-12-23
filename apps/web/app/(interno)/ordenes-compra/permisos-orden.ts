import {
  ESTADOS_ANULABLES_ORDEN_COMPRA,
  ESTADOS_EDITABLES_ORDEN_COMPRA,
  type OrdenCompra,
  type RespuestaSesion,
} from '@lotiva/shared';

// Solo deciden qué botones se muestran: la API vuelve a revisar todo al guardar.

export function puedeEditarOrden(sesion: RespuestaSesion, orden: OrdenCompra): boolean {
  return (
    ESTADOS_EDITABLES_ORDEN_COMPRA.includes(orden.estado) &&
    sesion.permisos.includes('ordenes_compra.editar')
  );
}

export function puedeEmitirOrden(sesion: RespuestaSesion, orden: OrdenCompra): boolean {
  return orden.estado === 'borrador' && sesion.permisos.includes('ordenes_compra.editar');
}

export function puedeAnularOrden(sesion: RespuestaSesion, orden: OrdenCompra): boolean {
  return (
    ESTADOS_ANULABLES_ORDEN_COMPRA.includes(orden.estado) &&
    sesion.permisos.includes('ordenes_compra.anular')
  );
}
