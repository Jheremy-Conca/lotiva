import { respuestaRolesSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../../lib/api';
import { obtenerSesion } from '../../lib/sesion';
import { ErrorSesion, Marco, Seccion, SinPermiso } from '../componentes/marco';
import { Aviso } from '../componentes/ui';
import { FormularioPermisos } from './permisos-cliente';

export default async function Roles() {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('roles.ver')) return <SinPermiso sesion={sesion} />;

  const { estado, cuerpo } = await llamarApi('/roles');
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) {
    return (
      <Marco sesion={sesion}>
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      </Marco>
    );
  }
  const puedeEditar = sesion.permisos.includes('roles.editar');

  return (
    <Marco sesion={sesion}>
      <p className="text-sm text-muted-foreground">
        Los cambios rigen desde la siguiente acción de cada persona y quedan en la auditoría.
      </p>
      {respuestaRolesSchema.parse(cuerpo).map((rol) => (
        <Seccion key={rol.id} titulo={rol.nombre}>
          <FormularioPermisos rol={rol} puedeEditar={puedeEditar} />
        </Seccion>
      ))}
    </Marco>
  );
}
