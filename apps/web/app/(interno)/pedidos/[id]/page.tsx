import {
  compararCantidades,
  formatearCantidad,
  formatearMonto,
  pedidoSchema,
  sumarPorProducto,
  tieneDescuento,
  type Pedido,
} from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Truck } from 'lucide-react';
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
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { AccionesPedido } from '../acciones-pedido';
import { EstadoDespachoInsignia } from '../../despachos/estado-despacho';
import { EstadoPedidoInsignia } from '../estado-pedido';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});
const cuando = (momento: string) => formatoMomento.format(new Date(momento));

export default async function FichaPedido({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('pedidos.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/pedidos/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Pedido" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const pedido = pedidoSchema.parse(respuesta.cuerpo);
  const faltan = faltantes(pedido);
  const puedeAprobar =
    sesion.permisos.includes('pedidos.aprobar') &&
    (pedido.estado === 'por_aprobar' ||
      (pedido.estado === 'aprobado' && pedido.despachos.every((d) => d.estado === 'anulado')));
  const puedeDespachar =
    sesion.permisos.includes('pedidos.despachar') && pedido.estado === 'aprobado';

  return (
    <>
      <Encabezado titulo={`Pedido ${pedido.numero}`} descripcion={pedido.cliente.nombre}>
        <EstadoPedidoInsignia estado={pedido.estado} />
      </Encabezado>
      {(puedeAprobar || puedeDespachar) && (
        <div className="flex flex-wrap items-center gap-2">
          {puedeDespachar && (
            <Button asChild>
              <Link href={`/pedidos/${pedido.id}/despachar`}>
                <Truck />
                Preparar despacho
              </Link>
            </Button>
          )}
          {puedeAprobar && (
            <AccionesPedido key={pedido.estado} pedido={pedido} alcanza={faltan.size === 0} />
          )}
        </div>
      )}
      {pedido.anulacion && (
        <Aviso tipo="error">
          Anulado por {pedido.anulacion.por.nombre} el {cuando(pedido.anulacion.en)} · Motivo:{' '}
          {pedido.anulacion.motivo}
        </Aviso>
      )}
      {pedido.aprobacion && pedido.estado === 'aprobado' && (
        <Aviso tipo="exito">
          Aprobado por {pedido.aprobacion.por.nombre} el {cuando(pedido.aprobacion.en)} ·{' '}
          {pedido.despachos.some((d) => d.estado === 'despachado')
            ? `Despacho parcial: lo que falta sigue reservado en ${pedido.almacen.nombre}.`
            : `Su stock está reservado en ${pedido.almacen.nombre}.`}
        </Aviso>
      )}
      {pedido.estado === 'despachado' && (
        <Aviso tipo="exito">Despachado completo desde {pedido.almacen.nombre}.</Aviso>
      )}
      {pedido.estado === 'por_aprobar' && faltan.size > 0 && (
        <Aviso tipo="error">
          No alcanza el stock de{' '}
          {faltan.size === 1 ? 'un producto' : `${String(faltan.size)} productos`} en{' '}
          {pedido.almacen.nombre}: no se puede aprobar hasta que ingrese más stock o se anule otro
          pedido.
        </Aviso>
      )}
      <Seccion titulo="Datos del pedido">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <Dato titulo="Cliente">
            {pedido.cliente.nombre} · {pedido.cliente.tipoDocumento.toUpperCase()}{' '}
            {pedido.cliente.numeroDocumento}
          </Dato>
          <Dato titulo="Dirección">{pedido.cliente.direccion ?? '—'}</Dato>
          <Dato titulo="Proforma">
            <Link
              href={`/proformas/${pedido.proforma.id}`}
              className="underline-offset-4 hover:underline"
            >
              {pedido.proforma.numero}
            </Link>
          </Dato>
          <Dato titulo="Almacén">{pedido.almacen.nombre}</Dato>
          <Dato titulo="Vendedor">{pedido.vendedor.nombre}</Dato>
          <Dato titulo="Creado">
            {cuando(pedido.creadoEn)} por {pedido.creadoPor.nombre}
          </Dato>
          {pedido.tipoCambio && <Dato titulo="Tipo de cambio">{pedido.tipoCambio}</Dato>}
          {pedido.nota && <Dato titulo="Nota">{pedido.nota}</Dato>}
        </dl>
      </Seccion>
      <Lineas pedido={pedido} faltan={faltan} />
      {pedido.despachos.length > 0 && (
        <Seccion titulo="Despachos">
          <ul className="space-y-1 text-sm">
            {pedido.despachos.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/despachos/${d.id}`}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {d.numero}
                </Link>{' '}
                <EstadoDespachoInsignia estado={d.estado} /> · {cuando(d.creadoEn)} por{' '}
                {d.creadoPor.nombre}
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      <div>
        <Button variant="ghost" asChild>
          <Link href="/pedidos">Volver a pedidos</Link>
        </Button>
      </div>
    </>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{titulo}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

/** Productos cuyo pedido (sumando líneas repetidas) supera lo disponible. */
function faltantes(pedido: Pedido): Set<string> {
  const faltan = new Set<string>();
  if (pedido.estado !== 'por_aprobar') return faltan;
  for (const [productoId, cantidad] of sumarPorProducto(pedido.lineas)) {
    const disponible = pedido.lineas.find((l) => l.productoId === productoId)?.disponible;
    if (
      disponible !== null &&
      disponible !== undefined &&
      compararCantidades(cantidad, disponible) > 0
    ) {
      faltan.add(productoId);
    }
  }
  return faltan;
}

function Lineas({ pedido, faltan }: { pedido: Pedido; faltan: Set<string> }) {
  const monto = (valor: string) => formatearMonto(valor, pedido.moneda);
  const conDisponible = pedido.estado === 'por_aprobar';
  const conDespacho = pedido.estado === 'aprobado' || pedido.estado === 'despachado';
  const columnas = 4 + (conDisponible ? 1 : 0) + (conDespacho ? 3 : 0);
  return (
    <Seccion titulo="Productos">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead className="text-right">Cantidad</TableHead>
            {conDisponible && <TableHead className="text-right">Disponible</TableHead>}
            {conDespacho && <TableHead className="text-right">Preparado</TableHead>}
            {conDespacho && <TableHead className="text-right">Despachado</TableHead>}
            {conDespacho && <TableHead className="text-right">Falta</TableHead>}
            <TableHead className="text-right">Valor unitario</TableHead>
            <TableHead className="text-right">Valor de venta</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pedido.lineas.map((l, i) => (
            <TableRow key={`${l.productoId}-${String(i)}`}>
              <TableCell className="tabular-nums">{l.codigo}</TableCell>
              <TableCell>{l.descripcion}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(l.cantidad)} {l.unidad}
              </TableCell>
              {conDisponible && (
                <TableCell
                  className={`text-right tabular-nums ${faltan.has(l.productoId) ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
                >
                  {formatearCantidad(l.disponible ?? '0')} {l.unidad}
                  {faltan.has(l.productoId) ? ' · no alcanza' : ''}
                </TableCell>
              )}
              {conDespacho && (
                <TableCell className="text-right tabular-nums">
                  {formatearCantidad(l.preparado)} {l.unidad}
                </TableCell>
              )}
              {conDespacho && (
                <TableCell className="text-right tabular-nums">
                  {formatearCantidad(l.despachado)} {l.unidad}
                </TableCell>
              )}
              {conDespacho && (
                <TableCell className="text-right tabular-nums">
                  {formatearCantidad(l.pendiente)} {l.unidad}
                </TableCell>
              )}
              <TableCell className="text-right tabular-nums">{monto(l.precio)}</TableCell>
              <TableCell className="text-right tabular-nums">
                {monto(l.importe)}
                {tieneDescuento(l.descuento) && (
                  <span className="block text-xs text-muted-foreground">
                    Dscto. {formatearCantidad(l.descuento)} %: −{monto(l.descuentoMonto)}
                  </span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <Total texto="Valor de venta" valor={monto(pedido.gravado)} columnas={columnas} />
          <Total texto={`IGV ${pedido.tasaIgv} %`} valor={monto(pedido.igv)} columnas={columnas} />
          <Total texto="Total" valor={monto(pedido.total)} columnas={columnas} fuerte />
        </TableFooter>
      </Table>
    </Seccion>
  );
}

function Total({
  texto,
  valor,
  columnas,
  fuerte = false,
}: {
  texto: string;
  valor: string;
  columnas: number;
  fuerte?: boolean;
}) {
  return (
    <TableRow>
      <TableCell colSpan={columnas} className="text-right">
        {texto}
      </TableCell>
      <TableCell className={`text-right tabular-nums ${fuerte ? 'font-semibold' : ''}`}>
        {valor}
      </TableCell>
    </TableRow>
  );
}
