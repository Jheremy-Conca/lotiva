import {
  ETIQUETAS_MONEDAS,
  formatearCantidad,
  formatearMonto,
  recepcionSchema,
  type Recepcion,
} from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { AnularRecepcion } from '../acciones-recepcion';
import { EstadoRecepcionInsignia } from '../estado-recepcion';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

export default async function FichaRecepcion({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/recepciones/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Recepción" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const recepcion = recepcionSchema.parse(respuesta.cuerpo);
  const puedeAnular =
    recepcion.estado === 'registrada' && sesion.permisos.includes('inventario.anular');
  const verOrden = sesion.permisos.includes('ordenes_compra.ver');
  const cuando = (momento: string) => formatoMomento.format(new Date(momento));

  return (
    <>
      <Encabezado titulo={`Recepción ${recepcion.numero}`} descripcion={recepcion.proveedor.nombre}>
        <div className="flex items-center gap-3">
          <EstadoRecepcionInsignia estado={recepcion.estado} />
          {puedeAnular && <AnularRecepcion recepcion={recepcion} />}
        </div>
      </Encabezado>
      {recepcion.anulacion ? (
        <Aviso tipo="error">
          Anulada por {recepcion.anulacion.por.nombre} el {cuando(recepcion.anulacion.en)} · Motivo:{' '}
          {recepcion.anulacion.motivo}
        </Aviso>
      ) : (
        <Aviso tipo="exito">
          Registrada por {recepcion.creadaPor.nombre} el {cuando(recepcion.creadaEn)}. El stock ya
          subió en {recepcion.almacen.nombre}.
        </Aviso>
      )}
      <Seccion titulo="Datos de la recepción">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Orden de compra</dt>
          <dd className="tabular-nums">
            {verOrden ? (
              <Link className="underline" href={`/ordenes-compra/${recepcion.orden.id}`}>
                {recepcion.orden.numero}
              </Link>
            ) : (
              recepcion.orden.numero
            )}
          </dd>
          <dt className="text-muted-foreground">Proveedor</dt>
          <dd>
            <span className="font-medium">{recepcion.proveedor.nombre}</span>{' '}
            <span className="text-muted-foreground">
              {recepcion.proveedor.tipoDocumento.toUpperCase()}{' '}
              {recepcion.proveedor.numeroDocumento}
            </span>
          </dd>
          <dt className="text-muted-foreground">Almacén</dt>
          <dd>{recepcion.almacen.nombre}</dd>
          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="tabular-nums">{formatearDia(recepcion.fecha)}</dd>
          <dt className="text-muted-foreground">Factura</dt>
          <dd>{recepcion.factura ?? '—'}</dd>
          <dt className="text-muted-foreground">Guía</dt>
          <dd>{recepcion.guia ?? '—'}</dd>
          {recepcion.costoTotal !== null && (
            <>
              <dt className="text-muted-foreground">Moneda de la orden</dt>
              <dd>
                {ETIQUETAS_MONEDAS[recepcion.moneda]}
                {recepcion.tipoCambio && (
                  <span className="text-muted-foreground">
                    {' '}
                    · tipo de cambio {recepcion.tipoCambio}
                  </span>
                )}
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Notas</dt>
          <dd className="whitespace-pre-line">{recepcion.notas ?? '—'}</dd>
        </dl>
      </Seccion>
      <Lineas recepcion={recepcion} />
      <div>
        <Button variant="ghost" asChild>
          <Link href="/recepciones">Volver a recepciones</Link>
        </Button>
      </div>
    </>
  );
}

function Lineas({ recepcion }: { recepcion: Recepcion }) {
  const conCosto = recepcion.costoTotal !== null;
  return (
    <Seccion
      titulo="Productos recibidos"
      descripcion={
        conCosto
          ? 'El costo va en soles por la unidad del producto, sin IGV.'
          : 'Lo que entró al stock, en la unidad de cada producto.'
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead>Lote</TableHead>
            <TableHead>Vence</TableHead>
            <TableHead className="text-right">Recibido</TableHead>
            <TableHead className="text-right">Entra al stock</TableHead>
            {conCosto && <TableHead className="text-right">Costo unit.</TableHead>}
            {conCosto && <TableHead className="text-right">Costo</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {recepcion.lineas.map((linea, indice) => (
            <TableRow key={`${linea.productoId}-${String(indice)}`}>
              <TableCell className="tabular-nums">{linea.codigo}</TableCell>
              <TableCell>{linea.descripcion}</TableCell>
              <TableCell className="font-medium">{linea.lote}</TableCell>
              <TableCell className="tabular-nums">
                {linea.vencimiento ? formatearDia(linea.vencimiento) : '—'}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(linea.cantidad)} {linea.unidad}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(linea.cantidadBase)} {linea.unidadProducto}
              </TableCell>
              {conCosto && (
                <TableCell className="text-right tabular-nums">
                  {linea.costoUnitario
                    ? `${formatearMonto(linea.costoUnitario, 'PEN')} / ${linea.unidadProducto}`
                    : ''}
                </TableCell>
              )}
              {conCosto && (
                <TableCell className="text-right tabular-nums">
                  {linea.costoTotal ? formatearMonto(linea.costoTotal, 'PEN') : ''}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
        {conCosto && recepcion.costoTotal && (
          <TableFooter className="tabular-nums">
            <TableRow>
              <TableCell colSpan={7} className="text-right font-semibold">
                Costo total
              </TableCell>
              <TableCell className="text-right font-semibold">
                {formatearMonto(recepcion.costoTotal, 'PEN')}
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </Seccion>
  );
}
