import { respuestaUsuariosSchema } from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../../lib/api';
import { obtenerSesion } from '../../lib/sesion';
import { ErrorSesion, Marco, Seccion, SinPermiso } from '../componentes/marco';
import { Aviso, Boton } from '../componentes/ui';
import { AccionesMiembro, FormularioInvitacion } from './usuarios-cliente';

export default async function Usuarios({
  searchParams,
}: {
  searchParams: Promise<{ busqueda?: string; pagina?: string }>;
}) {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  const puedeVer = sesion.permisos.includes('usuarios.ver');
  const puedeInvitar = sesion.permisos.includes('usuarios.invitar');
  if (!sesion.empresaActiva) redirect('/');
  if (!puedeVer && !puedeInvitar) return <SinPermiso sesion={sesion} />;

  return (
    <Marco sesion={sesion}>
      {puedeInvitar && (
        <Seccion titulo="Invitar a una persona">
          <FormularioInvitacion />
        </Seccion>
      )}
      {puedeVer && (
        <ListaUsuarios
          filtros={await searchParams}
          puedeEditar={sesion.permisos.includes('usuarios.editar')}
          miId={sesion.usuario.id}
        />
      )}
    </Marco>
  );
}

async function ListaUsuarios({
  filtros,
  puedeEditar,
  miId,
}: {
  filtros: { busqueda?: string; pagina?: string };
  puedeEditar: boolean;
  miId: string;
}) {
  const consulta = new URLSearchParams();
  if (filtros.busqueda) consulta.set('busqueda', filtros.busqueda);
  if (filtros.pagina) consulta.set('pagina', filtros.pagina);
  const { estado, cuerpo } = await llamarApi(`/usuarios?${consulta.toString()}`);
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <Seccion titulo="Usuarios de la empresa">
      <form className="mb-4 flex gap-2" role="search">
        <input
          name="busqueda"
          defaultValue={filtros.busqueda ?? ''}
          placeholder="Buscar por nombre o correo"
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm"
        />
        <Boton type="submit" variante="secundario">
          Buscar
        </Boton>
      </form>

      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <Tabla
          datos={respuestaUsuariosSchema.parse(cuerpo)}
          busqueda={filtros.busqueda}
          puedeEditar={puedeEditar}
          miId={miId}
        />
      )}
    </Seccion>
  );
}

function Tabla({
  datos,
  busqueda,
  puedeEditar,
  miId,
}: {
  datos: ReturnType<typeof respuestaUsuariosSchema.parse>;
  busqueda: string | undefined;
  puedeEditar: boolean;
  miId: string;
}) {
  if (datos.elementos.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {busqueda ? 'Ningún usuario coincide con la búsqueda.' : 'Todavía no hay usuarios.'}
      </p>
    );
  }
  const paginas = Math.max(1, Math.ceil(datos.total / datos.porPagina));
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    return `/usuarios?${parametros.toString()}`;
  };

  return (
    <>
      <ul className="divide-y divide-border">
        {datos.elementos.map((miembro) => (
          <li
            key={miembro.usuarioId}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div className={miembro.activa ? '' : 'text-muted-foreground'}>
              <p className="font-medium">
                {miembro.nombre}
                {miembro.usuarioId === miId && <span className="ml-2 text-xs">(tú)</span>}
                {!miembro.activa && (
                  <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    Desactivado
                  </span>
                )}
              </p>
              <p className="text-sm">{miembro.correo}</p>
            </div>
            {puedeEditar ? (
              <AccionesMiembro
                // Al cambiar el rol o el estado se vuelve a montar y se limpia la confirmación.
                key={`${miembro.rol.codigo}-${String(miembro.activa)}`}
                miembro={miembro}
                esUno={miembro.usuarioId === miId}
              />
            ) : (
              <span className="text-sm text-muted-foreground">{miembro.rol.nombre}</span>
            )}
          </li>
        ))}
      </ul>
      <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
        <span className="text-muted-foreground">
          {datos.total} usuarios · página {datos.pagina} de {paginas}
        </span>
        <span className="flex gap-3">
          {datos.pagina > 1 && (
            <Link href={enlace(datos.pagina - 1)} className="underline">
              Anterior
            </Link>
          )}
          {datos.pagina < paginas && (
            <Link href={enlace(datos.pagina + 1)} className="underline">
              Siguiente
            </Link>
          )}
        </span>
      </nav>
    </>
  );
}
