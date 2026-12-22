import { obtenerSesion } from '../lib/sesion';
import { ErrorSesion, Marco, Seccion } from './componentes/marco';
import { ElegirEmpresa } from './inicio-cliente';

// Inicio provisional: muestra la sesión. Las pantallas completas llegan en la tarea 6.
export default async function Inicio() {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  const { empresaActiva } = sesion;

  return (
    <Marco sesion={sesion}>
      {sesion.empresas.length === 0 ? (
        <Seccion titulo="Sin empresa">
          <p className="text-sm text-slate-600">
            Todavía no perteneces a ninguna empresa. Pide a un administrador que te invite.
          </p>
        </Seccion>
      ) : empresaActiva ? (
        <Seccion titulo={empresaActiva.nombreComercial ?? empresaActiva.razonSocial}>
          <p className="text-sm text-slate-600">
            {empresaActiva.razonSocial} · Tu rol: <strong>{empresaActiva.rol.nombre}</strong>
          </p>
        </Seccion>
      ) : (
        <Seccion titulo="Elige una empresa">
          <p className="text-sm text-slate-600">Perteneces a varias empresas.</p>
        </Seccion>
      )}

      {sesion.empresas.length > 1 && (
        <Seccion titulo="Tus empresas">
          <ElegirEmpresa empresas={sesion.empresas} activaId={empresaActiva?.id ?? null} />
        </Seccion>
      )}
    </Marco>
  );
}
