import { despachoSchema, formatearCantidad } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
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
import { EstadoDespachoInsignia } from '../estado-despacho';
import { AccionesDespacho } from './acciones-despacho';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});
const fecha = (dia: string | null) => (dia ? dia.split('-').reverse().join('/') : '—');

export default async function FichaDespacho({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('pedidos.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/despachos/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Despacho" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const despacho = despachoSchema.parse(respuesta.cuerpo);
  return (
    <>
      <Encabezado titulo={`Despacho ${despacho.numero}`} descripcion={despacho.cliente}>
        <EstadoDespachoInsignia estado={despacho.estado} />
      </Encabezado>
      {despacho.estado === 'preparado' && sesion.permisos.includes('pedidos.despachar') && (
        <AccionesDespacho despacho={despacho} />
      )}
      {despacho.estado === 'preparado' && (
        <Aviso tipo="exito">
          Preparado: los lotes están elegidos, pero todavía no salió nada del stock. Lo del pedido
          sigue reservado.
        </Aviso>
      )}
      {despacho.salida && (
        <Aviso tipo="exito">
          Salió del almacén: despachado por {despacho.salida.por.nombre} el{' '}
          {formatoMomento.format(new Date(despacho.salida.en))}.
        </Aviso>
      )}
      {despacho.anulacion && (
        <Aviso tipo="error">
          Anulado por {despacho.anulacion.por.nombre} el{' '}
          {formatoMomento.format(new Date(despacho.anulacion.en))} · Motivo:{' '}
          {despacho.anulacion.motivo}
        </Aviso>
      )}
      <Seccion titulo="Datos del despacho">
        <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Pedido</dt>
            <dd className="font-medium">
              <Link
                href={`/pedidos/${despacho.pedido.id}`}
                className="underline-offset-4 hover:underline"
              >
                {despacho.pedido.numero}
              </Link>
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Almacén</dt>
            <dd className="font-medium">{despacho.almacen.nombre}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Preparado</dt>
            <dd className="font-medium">
              {formatoMomento.format(new Date(despacho.creadoEn))} por {despacho.creadoPor.nombre}
            </dd>
          </div>
          {despacho.nota && (
            <div>
              <dt className="text-muted-foreground">Nota</dt>
              <dd className="font-medium">{despacho.nota}</dd>
            </div>
          )}
        </dl>
      </Seccion>
      <Seccion titulo={despacho.estado === 'despachado' ? 'Lo que salió' : 'Lo preparado'}>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Lote</TableHead>
              <TableHead>Vence</TableHead>
              <TableHead className="text-right">Cantidad</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {despacho.lineas.map((l) => (
              <TableRow key={`${l.productoId}-${l.lote}`}>
                <TableCell className="tabular-nums">{l.codigo}</TableCell>
                <TableCell>{l.descripcion}</TableCell>
                <TableCell className="font-medium">{l.lote}</TableCell>
                <TableCell>{fecha(l.vencimiento)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatearCantidad(l.cantidad)} {l.unidad}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href={`/pedidos/${despacho.pedido.id}`}>Volver al pedido</Link>
        </Button>
      </div>
    </>
  );
}
