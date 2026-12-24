import { respuestaAlmacenesSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioFraccionamiento } from '../formulario-fraccionamiento';

export default async function NuevoFraccionamiento() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.mover')) return <SinPermiso />;

  const respuesta = await llamarApi('/almacenes');
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  return (
    <>
      <Encabezado
        titulo="Nuevo fraccionamiento"
        descripcion="El número y la fecha se asignan al registrar."
      />
      {respuesta.estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      ) : (
        <FormularioFraccionamiento
          almacenes={respuestaAlmacenesSchema.parse(respuesta.cuerpo).filter((a) => a.activo)}
        />
      )}
    </>
  );
}
