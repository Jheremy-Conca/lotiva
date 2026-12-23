import {
  ETIQUETAS_MONEDAS,
  formatearCantidad,
  formatearMonto,
  normalizarCantidad,
  ESTADOS_ORDEN_RECIBIBLES,
  ordenCompraSchema,
  respuestaRecepcionesSchema,
  type OrdenCompra,
} from '@lotiva/shared';
import { PackagePlus, Pencil } from 'lucide-react';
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
import { TablaRecepciones } from '../../recepciones/tabla-recepciones';
import { AccionesOrden } from '../acciones-orden';
import { EstadoOrdenInsignia } from '../estado-orden';
import { puedeAnularOrden, puedeEditarOrden, puedeEmitirOrden } from '../permisos-orden';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

export default async function FichaOrden({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('ordenes_compra.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/ordenes-compra/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Orden de compra" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const orden = ordenCompraSchema.parse(respuesta.cuerpo);
  const permisos = {
    emitir: puedeEmitirOrden(sesion, orden),
    anular: puedeAnularOrden(sesion, orden),
  };
  const cuando = (momento: string) => formatoMomento.format(new Date(momento));
  const puedeRecibir =
    (ESTADOS_ORDEN_RECIBIBLES as readonly string[]).includes(orden.estado) &&
    sesion.permisos.includes('inventario.mover');
  const recepciones = sesion.permisos.includes('inventario.ver')
    ? await llamarApi(`/recepciones?ordenId=${orden.id}`)
    : null;

  return (
    <>
      <Encabezado titulo={`Orden de compra ${orden.numero}`} descripcion={orden.proveedor.nombre}>
        <div className="flex items-center gap-3">
          <EstadoOrdenInsignia estado={orden.estado} />
          {puedeRecibir && (
            <Button asChild>
              <Link href={`/recepciones/nueva?orden=${orden.id}`}>
                <PackagePlus />
                Recibir
              </Link>
            </Button>
          )}
          {puedeEditarOrden(sesion, orden) && (
            <Button variant="outline" asChild>
              <Link href={`/ordenes-compra/${orden.id}/editar`}>
                <Pencil />
                Editar
              </Link>
            </Button>
          )}
        </div>
      </Encabezado>
      {(permisos.emitir || permisos.anular) && (
        <AccionesOrden
          // Al cambiar de estado, se vuelve a montar con la orden nueva.
          key={orden.actualizadoEn}
          orden={orden}
          permisos={permisos}
        />
      )}
      {orden.anulacion && (
        <Aviso tipo="error">
          Anulada por {orden.anulacion.por.nombre} el {cuando(orden.anulacion.en)} · Motivo:{' '}
          {orden.anulacion.motivo}
        </Aviso>
      )}
      {orden.emision && !orden.anulacion && (
        <Aviso tipo="exito">
          Emitida por {orden.emision.por.nombre} el {cuando(orden.emision.en)}
        </Aviso>
      )}
      {orden.estado === 'borrador' && (
        <p className="text-sm text-muted-foreground">
          Borrador: revísala y emítela cuando esté lista para el proveedor.
        </p>
      )}
      <Datos orden={orden} />
      <Lineas orden={orden} />
      {recepciones && (
        <Seccion titulo="Recepciones de esta orden">
          {recepciones.estado !== 200 ? (
            <Aviso tipo="error">{mensajeDeError(recepciones.cuerpo)}</Aviso>
          ) : (
            <RecepcionesDeOrden cuerpo={recepciones.cuerpo} />
          )}
        </Seccion>
      )}
      <div>
        <Button variant="ghost" asChild>
          <Link href="/ordenes-compra">Volver a órdenes de compra</Link>
        </Button>
      </div>
    </>
  );
}

function Datos({ orden }: { orden: OrdenCompra }) {
  const vacio = <span className="text-muted-foreground">—</span>;
  return (
    <Seccion titulo="Datos de la orden">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted-foreground">Proveedor</dt>
        <dd>
          <span className="font-medium">{orden.proveedor.nombre}</span>{' '}
          <span className="text-muted-foreground">
            {orden.proveedor.tipoDocumento.toUpperCase()} {orden.proveedor.numeroDocumento}
          </span>
        </dd>
        <dt className="text-muted-foreground">Recibir en</dt>
        <dd>{orden.almacen.nombre}</dd>
        <dt className="text-muted-foreground">Fecha</dt>
        <dd className="tabular-nums">{formatearDia(orden.fecha)}</dd>
        <dt className="text-muted-foreground">Entrega esperada</dt>
        <dd className="tabular-nums">
          {orden.fechaEntrega ? formatearDia(orden.fechaEntrega) : vacio}
        </dd>
        <dt className="text-muted-foreground">Moneda</dt>
        <dd>
          {ETIQUETAS_MONEDAS[orden.moneda]}
          {orden.tipoCambio && (
            <span className="text-muted-foreground">
              {' '}
              · tipo de cambio {normalizarCantidad(orden.tipoCambio)}
            </span>
          )}
        </dd>
        <dt className="text-muted-foreground">Condición de pago</dt>
        <dd>{orden.condicionPago ?? vacio}</dd>
        <dt className="text-muted-foreground">Notas</dt>
        <dd className="whitespace-pre-line">{orden.notas ?? vacio}</dd>
        <dt className="text-muted-foreground">Creada por</dt>
        <dd>{orden.creadaPor.nombre}</dd>
      </dl>
    </Seccion>
  );
}

function Lineas({ orden }: { orden: OrdenCompra }) {
  const tasa = formatearCantidad(normalizarCantidad(orden.tasaIgv));
  const monto = (valor: string) => formatearMonto(valor, orden.moneda);
  return (
    <Seccion titulo="Productos">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead className="text-right">Cantidad</TableHead>
            <TableHead className="text-right">Recibido</TableHead>
            <TableHead className="text-right">Costo unit. sin IGV</TableHead>
            <TableHead className="text-right">Importe</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orden.lineas.map((linea, indice) => (
            <TableRow key={`${linea.productoId}-${String(indice)}`}>
              <TableCell className="tabular-nums">{linea.codigo}</TableCell>
              <TableCell>{linea.descripcion}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(linea.cantidad)} {linea.unidad}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(linea.cantidadRecibida)} {linea.unidad}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(normalizarCantidad(linea.precio))} / {linea.unidad}
              </TableCell>
              <TableCell className="text-right tabular-nums">{monto(linea.importe)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter className="tabular-nums">
          <TableRow>
            <TableCell colSpan={5} className="text-right">
              Subtotal
            </TableCell>
            <TableCell className="text-right">{monto(orden.gravado)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={5} className="text-right">
              IGV ({tasa} %)
            </TableCell>
            <TableCell className="text-right">{monto(orden.igv)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={5} className="text-right font-semibold">
              Total
            </TableCell>
            <TableCell className="text-right font-semibold">{monto(orden.total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Seccion>
  );
}

function RecepcionesDeOrden({ cuerpo }: { cuerpo: unknown }) {
  const datos = respuestaRecepcionesSchema.parse(cuerpo);
  if (datos.elementos.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no se recibió nada.</p>;
  }
  return (
    <>
      <TablaRecepciones elementos={datos.elementos} conOrden={false} />
      {datos.total > datos.elementos.length && (
        <p className="mt-2 text-sm text-muted-foreground">
          Se muestran las {datos.elementos.length} más recientes de {datos.total}.
        </p>
      )}
    </>
  );
}
