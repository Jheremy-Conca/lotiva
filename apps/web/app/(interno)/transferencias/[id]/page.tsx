import { formatearCantidad, transferenciaSchema } from '@lotiva/shared';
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
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

export default async function FichaTransferencia({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/transferencias/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Transferencia" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const transferencia = transferenciaSchema.parse(respuesta.cuerpo);

  return (
    <>
      <Encabezado
        titulo={`Transferencia ${transferencia.numero}`}
        descripcion={`${transferencia.origen.nombre} → ${transferencia.destino.nombre}`}
      />
      <Aviso tipo="exito">
        Registrada por {transferencia.creadoPor.nombre} el{' '}
        {formatoMomento.format(new Date(transferencia.creadoEn))}. El stock ya pasó de{' '}
        {transferencia.origen.nombre} a {transferencia.destino.nombre}.
      </Aviso>
      <Seccion titulo="Datos de la transferencia">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Desde</dt>
          <dd>{transferencia.origen.nombre}</dd>
          <dt className="text-muted-foreground">Hacia</dt>
          <dd>{transferencia.destino.nombre}</dd>
          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="tabular-nums">{formatearDia(transferencia.fecha)}</dd>
          <dt className="text-muted-foreground">Nota</dt>
          <dd className="whitespace-pre-line">{transferencia.nota ?? '—'}</dd>
        </dl>
      </Seccion>
      <Seccion titulo="Lo que pasó" descripcion="En la unidad de cada producto.">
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
            {transferencia.lineas.map((linea, indice) => (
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
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/transferencias">Volver a transferencias</Link>
        </Button>
      </div>
    </>
  );
}
