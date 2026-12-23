import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion } from '../componentes/marco';
import { ElegirEmpresa } from './inicio-cliente';

export default async function Inicio() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  const { empresaActiva } = sesion;

  return (
    <>
      <Encabezado titulo={`Hola, ${sesion.usuario.nombre}`} />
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
    </>
  );
}
