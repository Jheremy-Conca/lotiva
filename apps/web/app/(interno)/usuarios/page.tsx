import { respuestaUsuariosSchema, type RespuestaUsuarios } from '@lotiva/shared';
import { Search } from 'lucide-react';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { EstadoMiembro, FormularioInvitacion, RolMiembro } from './usuarios-cliente';

type Filtros = { busqueda?: string; pagina?: string };

export default async function Usuarios({ searchParams }: { searchParams: Promise<Filtros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  const puedeVer = sesion.permisos.includes('usuarios.ver');
  const puedeInvitar = sesion.permisos.includes('usuarios.invitar');
  if (!puedeVer && !puedeInvitar) return <SinPermiso />;

  return (
    <>
      <Encabezado
        titulo="Usuarios"
        descripcion="Personas con acceso a esta empresa y el rol de cada una."
      />
      {puedeInvitar && (
        <Seccion
          titulo="Invitar a una persona"
          descripcion="Recibirá un correo para crear su contraseña. El enlace vence en 24 horas."
        >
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
    </>
  );
}

async function ListaUsuarios({
  filtros,
  puedeEditar,
  miId,
}: {
  filtros: Filtros;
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
        <Input
          name="busqueda"
          defaultValue={filtros.busqueda ?? ''}
          placeholder="Buscar por nombre o correo"
          aria-label="Buscar por nombre o correo"
        />
        <Button type="submit" variant="outline">
          <Search />
          Buscar
        </Button>
      </form>

      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <TablaUsuarios
          datos={respuestaUsuariosSchema.parse(cuerpo)}
          busqueda={filtros.busqueda}
          puedeEditar={puedeEditar}
          miId={miId}
        />
      )}
    </Seccion>
  );
}

function TablaUsuarios({
  datos,
  busqueda,
  puedeEditar,
  miId,
}: {
  datos: RespuestaUsuarios;
  busqueda: string | undefined;
  puedeEditar: boolean;
  miId: string;
}) {
  if (datos.elementos.length === 0) {
    return busqueda ? (
      <Vacio titulo="Ningún usuario coincide con la búsqueda">
        Prueba con otro nombre o correo.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay usuarios" />
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    return `/usuarios?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Persona</TableHead>
            <TableHead>Rol</TableHead>
            <TableHead>Estado</TableHead>
            {puedeEditar && <TableHead className="text-right">Acciones</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((miembro) => {
            const esUno = miembro.usuarioId === miId;
            return (
              <TableRow key={miembro.usuarioId}>
                <TableCell>
                  <p className="font-medium">
                    {miembro.nombre}
                    {esUno && <span className="ml-2 text-xs text-muted-foreground">(tú)</span>}
                  </p>
                  <p className="text-sm text-muted-foreground">{miembro.correo}</p>
                </TableCell>
                <TableCell>
                  {puedeEditar ? (
                    // Al cambiar el rol se vuelve a montar con el valor guardado.
                    <RolMiembro key={miembro.rol.codigo} miembro={miembro} />
                  ) : (
                    miembro.rol.nombre
                  )}
                </TableCell>
                <TableCell>
                  {miembro.activa ? (
                    <Badge variant="secondary">Activo</Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Desactivado
                    </Badge>
                  )}
                </TableCell>
                {puedeEditar && (
                  <TableCell className="text-right">
                    {/* Nadie se desactiva a sí mismo: la API también lo impide. */}
                    {!esUno && <EstadoMiembro miembro={miembro} />}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['usuario', 'usuarios']}
        enlace={enlace}
      />
    </>
  );
}
