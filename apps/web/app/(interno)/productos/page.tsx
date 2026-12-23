import {
  formatearMonto,
  respuestaCategoriasSchema,
  respuestaProductosSchema,
  type RespuestaProductos,
} from '@lotiva/shared';
import { FileSpreadsheet, Plus, Tags } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { FiltrosProductos } from './productos-cliente';

type Parametros = { busqueda?: string; categoriaId?: string; estado?: string; pagina?: string };

export default async function Productos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('productos.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('productos.editar');
  const puedeImportar = puedeEditar && sesion.permisos.includes('importaciones.usar');

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    categoriaId: parametros.categoriaId ?? '',
    estado: parametros.estado ?? 'activos',
  };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const [lista, categorias] = await Promise.all([
    llamarApi(`/productos?${consulta.toString()}`),
    llamarApi('/categorias'),
  ]);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado titulo="Productos" descripcion="Insumos de la empresa, con sus presentaciones.">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/productos/categorias">
              <Tags />
              Categorías
            </Link>
          </Button>
          {puedeImportar && (
            <Button variant="outline" asChild>
              <Link href="/productos/importar">
                <FileSpreadsheet />
                Importar desde Excel
              </Link>
            </Button>
          )}
          {puedeEditar && (
            <Button asChild>
              <Link href="/productos/nuevo">
                <Plus />
                Nuevo producto
              </Link>
            </Button>
          )}
        </div>
      </Encabezado>
      <Seccion titulo="Lista de productos">
        <FiltrosProductos
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
          categorias={
            categorias.estado === 200 ? respuestaCategoriasSchema.parse(categorias.cuerpo) : []
          }
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <TablaProductos
            datos={respuestaProductosSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeEditar={puedeEditar}
          />
        )}
      </Seccion>
    </>
  );
}

function TablaProductos({
  datos,
  filtros,
  puedeEditar,
}: {
  datos: RespuestaProductos;
  filtros: Record<string, string>;
  puedeEditar: boolean;
}) {
  const filtrado = Boolean(
    filtros['busqueda'] || filtros['categoriaId'] || filtros['estado'] !== 'activos',
  );
  if (datos.elementos.length === 0) {
    return filtrado ? (
      <Vacio titulo="Ningún producto coincide con la búsqueda">
        Prueba con otro nombre, código o filtro.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay productos">
        {puedeEditar ? (
          <Link className="underline" href="/productos/nuevo">
            Registra el primero
          </Link>
        ) : null}
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) parametros.set(clave, valor);
    }
    return `/productos?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Producto</TableHead>
            <TableHead>Categoría</TableHead>
            <TableHead>Unidad</TableHead>
            <TableHead className="text-right">Precio de lista</TableHead>
            <TableHead className="text-right">Presentaciones</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((producto) => (
            <TableRow key={producto.id}>
              <TableCell className="tabular-nums">{producto.codigo}</TableCell>
              <TableCell className="font-medium">
                <Link className="hover:underline" href={`/productos/${producto.id}`}>
                  {producto.nombre}
                </Link>
              </TableCell>
              <TableCell>
                {producto.categoria?.nombre ?? (
                  <span className="text-muted-foreground">Sin categoría</span>
                )}
              </TableCell>
              <TableCell>{producto.unidadBase}</TableCell>
              <TableCell className="text-right tabular-nums">
                {producto.precioLista ? (
                  formatearMonto(producto.precioLista.precio, producto.precioLista.moneda)
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{producto.presentaciones}</TableCell>
              <TableCell>
                {producto.activo ? (
                  <Badge variant="secondary">Activo</Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    Desactivado
                  </Badge>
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
        unidad={['producto', 'productos']}
        enlace={enlace}
      />
    </>
  );
}
