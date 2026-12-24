import {
  formatearCantidad,
  formatearMonto,
  respuestaStockSchema,
  type RespuestaStock,
} from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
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
import { almacenesParaFiltro, consulta } from './datos';
import { FiltrosInventario } from './filtros-inventario';

type Parametros = { busqueda?: string; almacenId?: string; pagina?: string };

export default async function Stock({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    almacenId: parametros.almacenId ?? '',
    vence: '',
  };
  const [lista, almacenes] = await Promise.all([
    llamarApi(`/inventario/stock?${consulta({ ...filtros, pagina: parametros.pagina })}`),
    almacenesParaFiltro(),
  ]);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Stock"
        descripcion="Lo que hay de cada producto, en su unidad, por almacén."
      />
      <Seccion titulo="Productos con stock">
        <FiltrosInventario
          key={consulta(filtros)}
          ruta="/inventario"
          filtros={filtros}
          almacenes={almacenes}
          conVencimiento={false}
          ayuda="Código o nombre del producto"
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista datos={respuestaStockSchema.parse(lista.cuerpo)} filtros={filtros} />
        )}
      </Seccion>
    </>
  );
}

function Lista({ datos, filtros }: { datos: RespuestaStock; filtros: Record<string, string> }) {
  if (datos.elementos.length === 0) {
    return Object.values(filtros).some(Boolean) ? (
      <Vacio titulo="Ningún producto con stock coincide">Prueba con otra búsqueda o almacén.</Vacio>
    ) : (
      <Vacio titulo="Todavía no hay stock">
        Entra con una recepción de compra o con un ajuste de inventario inicial.
      </Vacio>
    );
  }
  const conCosto = datos.elementos.some((e) => e.costoPromedio !== null);
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Producto</TableHead>
            <TableHead className="text-right">Stock</TableHead>
            <TableHead>Por almacén</TableHead>
            {conCosto && <TableHead className="text-right">Costo promedio</TableHead>}
            {conCosto && <TableHead className="text-right">Valor</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((e) => (
            <TableRow key={e.producto.id}>
              <TableCell className="tabular-nums">
                <Link
                  href={`/inventario/kardex?productoId=${e.producto.id}`}
                  className="underline-offset-4 hover:underline"
                  aria-label={`Kardex de ${e.producto.codigo}`}
                >
                  {e.producto.codigo}
                </Link>
              </TableCell>
              <TableCell className="font-medium">{e.producto.descripcion}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatearCantidad(e.cantidad)} {e.producto.unidad}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {e.almacenes
                  .map((a) => `${a.nombre}: ${formatearCantidad(a.cantidad)} ${e.producto.unidad}`)
                  .join(' · ')}
              </TableCell>
              {conCosto && (
                <TableCell className="text-right tabular-nums">
                  {e.costoPromedio
                    ? `${formatearMonto(e.costoPromedio, 'PEN')} / ${e.producto.unidad}`
                    : ''}
                </TableCell>
              )}
              {conCosto && (
                <TableCell className="text-right tabular-nums">
                  {e.valor ? formatearMonto(e.valor, 'PEN') : ''}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['producto', 'productos']}
        enlace={(pagina) => `/inventario?${consulta({ ...filtros, pagina: String(pagina) })}`}
      />
    </>
  );
}
