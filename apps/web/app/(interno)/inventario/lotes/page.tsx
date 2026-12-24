import {
  formatearCantidad,
  respuestaLotesSchema,
  type LoteStock,
  type RespuestaLotes,
} from '@lotiva/shared';
import Link from 'next/link';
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
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../../componentes/marco';
import { Paginacion } from '../../../componentes/paginacion';
import { Aviso } from '../../../componentes/ui';
import { almacenesParaFiltro, consulta } from '../datos';
import { FiltrosInventario } from '../filtros-inventario';

type Parametros = { busqueda?: string; almacenId?: string; vence?: string; pagina?: string };

export default async function Lotes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    almacenId: parametros.almacenId ?? '',
    vence: parametros.vence ?? '',
  };
  const [lista, almacenes] = await Promise.all([
    llamarApi(`/inventario/lotes?${consulta({ ...filtros, pagina: parametros.pagina })}`),
    almacenesParaFiltro(),
  ]);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Lotes y vencimientos"
        descripcion="Lotes con stock en cada almacén, del que vence primero al último."
      />
      <Seccion titulo="Lotes con stock">
        <FiltrosInventario
          key={consulta(filtros)}
          ruta="/inventario/lotes"
          filtros={filtros}
          almacenes={almacenes}
          conVencimiento
          ayuda="Producto o lote"
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista datos={respuestaLotesSchema.parse(lista.cuerpo)} filtros={filtros} />
        )}
      </Seccion>
    </>
  );
}

function Estado({ lote }: { lote: LoteStock }) {
  if (lote.estado === 'vencido') {
    return (
      <Badge variant="outline" className="text-destructive">
        Vencido
      </Badge>
    );
  }
  if (lote.estado === 'por_vencer') {
    return (
      <Badge variant="outline" className="text-amber-700 dark:text-amber-400">
        {lote.dias === 0
          ? 'Vence hoy'
          : `Vence en ${String(lote.dias)} ${lote.dias === 1 ? 'día' : 'días'}`}
      </Badge>
    );
  }
  return null;
}

function Lista({ datos, filtros }: { datos: RespuestaLotes; filtros: Record<string, string> }) {
  if (datos.elementos.length === 0) {
    return Object.values(filtros).some(Boolean) ? (
      <Vacio titulo="Ningún lote coincide">Prueba con otra búsqueda o filtro.</Vacio>
    ) : (
      <Vacio titulo="Todavía no hay lotes con stock" />
    );
  }
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Vence</TableHead>
            <TableHead />
            <TableHead>Producto</TableHead>
            <TableHead>Lote</TableHead>
            <TableHead>Almacén</TableHead>
            <TableHead className="text-right">Stock</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((l) => (
            <TableRow key={`${l.producto.id}-${l.lote}-${l.almacen.id}`}>
              <TableCell className="tabular-nums">
                {l.vencimiento ? formatearDia(l.vencimiento) : '—'}
              </TableCell>
              <TableCell>
                <Estado lote={l} />
              </TableCell>
              <TableCell>
                <span className="tabular-nums text-muted-foreground">{l.producto.codigo}</span>{' '}
                {l.producto.descripcion}
              </TableCell>
              <TableCell className="font-medium">
                <Link
                  href={`/inventario/kardex?${consulta({ productoId: l.producto.id, almacenId: l.almacen.id, lote: l.lote })}`}
                  className="underline-offset-4 hover:underline"
                  aria-label={`Kardex del lote ${l.lote}`}
                >
                  {l.lote}
                </Link>
              </TableCell>
              <TableCell>{l.almacen.nombre}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(l.cantidad)} {l.producto.unidad}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['lote', 'lotes']}
        enlace={(pagina) => `/inventario/lotes?${consulta({ ...filtros, pagina: String(pagina) })}`}
      />
    </>
  );
}
