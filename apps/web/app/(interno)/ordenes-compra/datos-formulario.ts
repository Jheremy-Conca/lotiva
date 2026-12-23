import { configuracionOrdenesCompraSchema, respuestaAlmacenesSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';

/** Almacenes activos y tasa de IGV para el formulario, o el error para mostrar. */
export async function datosFormularioOrden() {
  const [almacenes, configuracion] = await Promise.all([
    llamarApi('/almacenes'),
    llamarApi('/ordenes-compra/configuracion'),
  ]);
  if (almacenes.estado === 401 || configuracion.estado === 401) redirect('/iniciar-sesion');
  if (almacenes.estado !== 200) return { error: mensajeDeError(almacenes.cuerpo) } as const;
  if (configuracion.estado !== 200) return { error: mensajeDeError(configuracion.cuerpo) } as const;
  return {
    almacenes: respuestaAlmacenesSchema.parse(almacenes.cuerpo).filter((a) => a.activo),
    tasaIgv: configuracionOrdenesCompraSchema.parse(configuracion.cuerpo).tasaIgv,
  } as const;
}
