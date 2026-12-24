import { respuestaAlmacenesSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioAjuste } from '../formulario-ajuste';

export default async function NuevoAjuste() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.mover')) return <SinPermiso />;

  const respuesta = await llamarApi('/almacenes');
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  return (
    <>
      <Encabezado
        titulo="Nuevo ajuste de stock"
        descripcion="El número y la fecha se asignan al registrar."
      />
      {respuesta.estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      ) : (
        <FormularioAjuste
          almacenes={respuestaAlmacenesSchema.parse(respuesta.cuerpo).filter((a) => a.activo)}
          verCostos={sesion.permisos.includes('inventario.costos')}
        />
      )}
    </>
  );
}
