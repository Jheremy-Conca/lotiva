import { obtenerSesion } from '../lib/sesion';
import { ErrorSesion, Marco, Seccion } from './componentes/marco';
import { ElegirEmpresa } from './inicio-cliente';

export default async function Inicio() {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  const { empresaActiva } = sesion;

  return (
    <Marco sesion={sesion}>
      <h1 className="text-2xl font-semibold tracking-tight">Hola, {sesion.usuario.nombre}</h1>
      {sesion.empresas.length === 0 ? (
        <Seccion titulo="Sin empresa">
          <p className="text-sm text-muted-foreground">
            Todavía no perteneces a ninguna empresa. Pide a un administrador que te invite.
          </p>
        </Seccion>
      ) : empresaActiva ? (
        <Seccion titulo={empresaActiva.nombreComercial ?? empresaActiva.razonSocial}>
          <p className="text-sm text-muted-foreground">
            {empresaActiva.razonSocial} · Tu rol:{' '}
            <strong className="text-foreground">{empresaActiva.rol.nombre}</strong>
          </p>
        </Seccion>
      ) : (
        <Seccion titulo="Elige una empresa">
          <p className="mb-4 text-sm text-muted-foreground">
            Perteneces a varias empresas. Elige con cuál vas a trabajar; luego puedes cambiarla
            desde la barra superior.
          </p>
          <ElegirEmpresa empresas={sesion.empresas} activaId={null} />
        </Seccion>
      )}
    </Marco>
  );
}
