import {
  ETIQUETAS_TIPOS_AUDITORIA,
  TIPOS_AUDITORIA,
  ZONA_HORARIA,
  respuestaAuditoriaSchema,
  type RespuestaAuditoria,
  type TipoAuditoria,
} from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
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
import { FiltrosAuditoria } from './filtros-cliente';

const CAMPOS_FILTRO = ['desde', 'hasta', 'usuarioId', 'tipo'] as const;
type Filtros = Partial<Record<(typeof CAMPOS_FILTRO)[number] | 'pagina', string>>;

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_HORARIA,
  dateStyle: 'short',
  timeStyle: 'short',
});

function etiquetaTipo(tipo: string): string {
  return (TIPOS_AUDITORIA as readonly string[]).includes(tipo)
    ? ETIQUETAS_TIPOS_AUDITORIA[tipo as TipoAuditoria]
    : tipo;
}

/** Arma la consulta con los filtros que tienen valor (y la página, si se indica). */
function consulta(filtros: Filtros, pagina?: number): string {
  const parametros = new URLSearchParams();
  for (const campo of CAMPOS_FILTRO) {
    const valor = filtros[campo];
    if (valor) parametros.set(campo, valor);
  }
  if (pagina) parametros.set('pagina', String(pagina));
  else if (filtros.pagina) parametros.set('pagina', filtros.pagina);
  return parametros.toString();
}

export default async function Auditoria({ searchParams }: { searchParams: Promise<Filtros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('auditoria.ver')) return <SinPermiso />;

  const filtros = await searchParams;
  const { estado, cuerpo } = await llamarApi(`/auditoria?${consulta(filtros)}`);
  if (estado === 401) redirect('/iniciar-sesion');
  const datos = estado === 200 ? respuestaAuditoriaSchema.parse(cuerpo) : null;

  return (
    <>
      <Encabezado
        titulo="Auditoría"
        descripcion="Quién cambió qué y cuándo. Las fechas están en hora de Lima."
      />
      <Seccion titulo="Cambios registrados">
        <FiltrosAuditoria
          // Si cambian los filtros de la dirección, el formulario se vuelve a armar con ellos.
          key={consulta(filtros)}
          filtros={filtros}
          autores={datos?.autores ?? []}
        />
        {datos ? (
          <TablaAuditoria datos={datos} filtros={filtros} />
        ) : (
          <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
        )}
      </Seccion>
    </>
  );
}

function TablaAuditoria({ datos, filtros }: { datos: RespuestaAuditoria; filtros: Filtros }) {
  if (datos.elementos.length === 0) {
    return CAMPOS_FILTRO.some((campo) => filtros[campo]) ? (
      <Vacio titulo="Ningún cambio coincide con los filtros">
        Prueba con otras fechas o pulsa Limpiar.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay cambios registrados" />
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Quién</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>A quién</TableHead>
            <TableHead>Detalle</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((registro) => (
            <TableRow key={registro.id} className="align-top">
              <TableCell className="tabular-nums">
                {formatoFecha.format(new Date(registro.fecha))}
              </TableCell>
              <TableCell>{registro.autor?.nombre ?? 'Sistema'}</TableCell>
              <TableCell>
                <Badge variant="secondary">{etiquetaTipo(registro.tipo)}</Badge>
              </TableCell>
              <TableCell>{registro.objetivo ?? '—'}</TableCell>
              <TableCell className="whitespace-normal">
                {registro.detalle.length ? (
                  registro.detalle.map((linea) => <p key={linea}>{linea}</p>)
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['cambio', 'cambios']}
        enlace={(pagina) => `/auditoria?${consulta(filtros, pagina)}`}
      />
    </>
  );
}
