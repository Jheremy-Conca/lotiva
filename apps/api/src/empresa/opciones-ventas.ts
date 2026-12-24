import { OPCIONES_VENTAS_INICIALES, normalizarCantidad, type OpcionesVentas } from '@lotiva/shared';
import type { Transaccion } from '../base-datos/base-datos.service.js';

/** Opciones de ventas de la empresa; mientras no se guarden, las iniciales (tope 5 %, 3 días). */
export async function leerOpcionesVentas(
  tx: Transaccion,
  empresaId: string,
): Promise<OpcionesVentas> {
  const fila = await tx.configuracionVentas.findUnique({
    where: { empresaId },
    select: { topeDescuento: true, diasAvisoSolicitud: true, diasAvisoProforma: true },
  });
  if (!fila) return { ...OPCIONES_VENTAS_INICIALES };
  return {
    topeDescuento: normalizarCantidad(fila.topeDescuento.toFixed()),
    diasAvisoSolicitud: fila.diasAvisoSolicitud,
    diasAvisoProforma: fila.diasAvisoProforma,
  };
}
