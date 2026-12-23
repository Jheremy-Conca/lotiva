import {
  ETIQUETAS_TIPOS_AUDITORIA,
  TIPOS_AUDITORIA,
  ZONA_HORARIA,
  respuestaAuditoriaSchema,
  type RespuestaAuditoria,
  type TipoAuditoria,
} from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../../lib/api';
import { obtenerSesion } from '../../lib/sesion';
import { ErrorSesion, Marco, Seccion, SinPermiso } from '../componentes/marco';
import { Aviso, Boton } from '../componentes/ui';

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
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('auditoria.ver')) return <SinPermiso sesion={sesion} />;

  const filtros = await searchParams;
  const { estado, cuerpo } = await llamarApi(`/auditoria?${consulta(filtros)}`);
  if (estado === 401) redirect('/iniciar-sesion');
  const datos = estado === 200 ? respuestaAuditoriaSchema.parse(cuerpo) : null;

  return (
    <Marco sesion={sesion}>
      <Seccion titulo="Auditoría">
        <FormularioFiltros filtros={filtros} autores={datos?.autores ?? []} />
        {datos ? (
          <Tabla datos={datos} filtros={filtros} />
        ) : (
          <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
        )}
      </Seccion>
    </Marco>
  );
}

const estiloCampo = 'w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm';

function FormularioFiltros({
  filtros,
  autores,
}: {
  filtros: Filtros;
  autores: RespuestaAuditoria['autores'];
}) {
  return (
    <form className="mb-4 grid items-end gap-3 sm:grid-cols-5" aria-label="Filtros">
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">Desde</span>
        <input
          type="date"
          name="desde"
          defaultValue={filtros.desde ?? ''}
          className={estiloCampo}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">Hasta</span>
        <input
          type="date"
          name="hasta"
          defaultValue={filtros.hasta ?? ''}
          className={estiloCampo}
        />
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">Usuario</span>
        <select name="usuarioId" defaultValue={filtros.usuarioId ?? ''} className={estiloCampo}>
          <option value="">Todos</option>
          {autores.map((autor) => (
            <option key={autor.id} value={autor.id}>
              {autor.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        <span className="mb-1 block font-medium text-foreground">Tipo</span>
        <select name="tipo" defaultValue={filtros.tipo ?? ''} className={estiloCampo}>
          <option value="">Todos</option>
          {TIPOS_AUDITORIA.map((tipo) => (
            <option key={tipo} value={tipo}>
              {ETIQUETAS_TIPOS_AUDITORIA[tipo]}
            </option>
          ))}
        </select>
      </label>
      <span className="flex gap-2">
        <Boton type="submit">Filtrar</Boton>
        <Link href="/auditoria" className="self-center text-sm underline">
          Limpiar
        </Link>
      </span>
    </form>
  );
}

function Tabla({ datos, filtros }: { datos: RespuestaAuditoria; filtros: Filtros }) {
  const hayFiltros = CAMPOS_FILTRO.some((campo) => filtros[campo]);
  if (datos.elementos.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {hayFiltros
          ? 'Ningún cambio coincide con los filtros.'
          : 'Todavía no hay cambios registrados.'}
      </p>
    );
  }
  const paginas = Math.max(1, Math.ceil(datos.total / datos.porPagina));

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 font-medium">Fecha (Lima)</th>
              <th className="py-2 pr-3 font-medium">Quién</th>
              <th className="py-2 pr-3 font-medium">Tipo</th>
              <th className="py-2 pr-3 font-medium">A quién</th>
              <th className="py-2 font-medium">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {datos.elementos.map((registro) => (
              <tr key={registro.id} className="align-top">
                <td className="py-2 pr-3 whitespace-nowrap">
                  {formatoFecha.format(new Date(registro.fecha))}
                </td>
                <td className="py-2 pr-3">{registro.autor?.nombre ?? 'Sistema'}</td>
                <td className="py-2 pr-3">{etiquetaTipo(registro.tipo)}</td>
                <td className="py-2 pr-3">{registro.objetivo ?? '—'}</td>
                <td className="py-2">
                  {registro.detalle.length ? (
                    registro.detalle.map((linea) => <p key={linea}>{linea}</p>)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Páginas">
        <span className="text-muted-foreground">
          {datos.total} cambios · página {datos.pagina} de {paginas}
        </span>
        <span className="flex gap-3">
          {datos.pagina > 1 && (
            <Link href={`/auditoria?${consulta(filtros, datos.pagina - 1)}`} className="underline">
              Anterior
            </Link>
          )}
          {datos.pagina < paginas && (
            <Link href={`/auditoria?${consulta(filtros, datos.pagina + 1)}`} className="underline">
              Siguiente
            </Link>
          )}
        </span>
      </nav>
    </>
  );
}
