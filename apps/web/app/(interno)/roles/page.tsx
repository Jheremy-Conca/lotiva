import { respuestaRolesSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../componentes/marco';
import { Aviso } from '../../componentes/ui';
import { FormularioPermisos } from './permisos-cliente';

export default async function Roles() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('roles.ver')) return <SinPermiso />;

  const { estado, cuerpo } = await llamarApi('/roles');
  if (estado === 401) redirect('/iniciar-sesion');
  const puedeEditar = sesion.permisos.includes('roles.editar');

  return (
    <>
      <Encabezado
        titulo="Roles y permisos"
        descripcion="Los cambios rigen desde la siguiente acción de cada persona y quedan en la auditoría."
      />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        respuestaRolesSchema.parse(cuerpo).map((rol) => (
          <Seccion key={rol.id} titulo={rol.nombre}>
            <FormularioPermisos rol={rol} puedeEditar={puedeEditar} />
          </Seccion>
        ))
      )}
    </>
  );
}
