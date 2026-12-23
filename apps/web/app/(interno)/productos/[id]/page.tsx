import {
  ETIQUETAS_UNIDADES,
  formatearCantidad,
  formatearMonto,
  productoSchema,
  respuestaCategoriasSchema,
  type Producto,
} from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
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
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioProducto } from '../formulario-producto';
import { FormularioPrecioLista } from '../precio-lista-cliente';
import { EstadoProducto } from '../productos-cliente';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FichaProducto({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('productos.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('productos.editar');

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [respuesta, categorias] = await Promise.all([
    llamarApi(`/productos/${id}`),
    puedeEditar ? llamarApi('/categorias') : Promise.resolve(null),
  ]);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Producto" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const producto = productoSchema.parse(respuesta.cuerpo);

  return (
    <>
      <Encabezado titulo={producto.nombre} descripcion={`Código ${producto.codigo}`}>
        <div className="flex items-center gap-3">
          {!producto.activo && (
            <Badge variant="outline" className="text-muted-foreground">
              Desactivado
            </Badge>
          )}
          {puedeEditar && <EstadoProducto producto={producto} />}
        </div>
      </Encabezado>
      {puedeEditar && categorias?.estado === 200 ? (
        <div className="grid gap-6">
          <Seccion
            titulo="Precio de lista"
            descripcion="Se propone en la proforma cuando a un cliente nunca se le cotizó este producto."
          >
            <FormularioPrecioLista producto={producto} />
          </Seccion>
          <FormularioProducto
            // Tras guardar, se vuelve a montar con los datos guardados.
            key={JSON.stringify(producto)}
            producto={producto}
            categorias={respuestaCategoriasSchema.parse(categorias.cuerpo).filter((c) => c.activa)}
          />
        </div>
      ) : (
        <SoloLectura producto={producto} />
      )}
    </>
  );
}

/** Para quien solo puede ver productos. */
function SoloLectura({ producto }: { producto: Producto }) {
  return (
    <div className="grid gap-6">
      <Seccion titulo="Datos del producto">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Categoría</dt>
          <dd>{producto.categoria?.nombre ?? 'Sin categoría'}</dd>
          <dt className="text-muted-foreground">Unidad base</dt>
          <dd>{ETIQUETAS_UNIDADES[producto.unidadBase]}</dd>
          <dt className="text-muted-foreground">Precio de lista</dt>
          <dd>
            <PrecioDeLista producto={producto} />
          </dd>
        </dl>
      </Seccion>
      <Seccion titulo="Presentaciones">
        {producto.presentaciones.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin presentaciones fijas.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Presentación</TableHead>
                <TableHead className="text-right">Cantidad</TableHead>
                <TableHead className="text-right">En {producto.unidadBase}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {producto.presentaciones.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{p.nombre}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatearCantidad(p.cantidad)} {p.unidad}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatearCantidad(p.cantidadBase)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/productos">Volver a productos</Link>
        </Button>
      </div>
    </div>
  );
}

/** "S/ 42.00 por kg, sin IGV" o "Sin precio de lista". */
function PrecioDeLista({ producto }: { producto: Pick<Producto, 'precioLista' | 'unidadBase'> }) {
  if (!producto.precioLista)
    return <span className="text-muted-foreground">Sin precio de lista</span>;
  return (
    <span className="tabular-nums">
      {formatearMonto(producto.precioLista.precio, producto.precioLista.moneda)} por{' '}
      {producto.unidadBase}, sin IGV
    </span>
  );
}
