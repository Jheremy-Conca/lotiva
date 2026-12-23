import {
  ETIQUETAS_TIPOS_AJUSTE,
  ajusteSchema,
  esEntrada,
  formatearCantidad,
  formatearMonto,
  type Ajuste,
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
import { TipoAjusteInsignia } from '../tipo-ajuste';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

export default async function FichaAjuste({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/ajustes/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Ajuste" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const ajuste = ajusteSchema.parse(respuesta.cuerpo);

  return (
    <>
      <Encabezado
        titulo={`Ajuste ${ajuste.numero}`}
        descripcion={ETIQUETAS_TIPOS_AJUSTE[ajuste.tipo]}
      >
        <TipoAjusteInsignia tipo={ajuste.tipo} />
      </Encabezado>
      <Aviso tipo="exito">
        Registrado por {ajuste.creadoPor.nombre} el{' '}
        {formatoMomento.format(new Date(ajuste.creadoEn))}. El stock ya{' '}
        {esEntrada(ajuste.tipo) ? 'subió' : 'bajó'} en {ajuste.almacen.nombre}.
      </Aviso>
      <Seccion titulo="Datos del ajuste">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Almacén</dt>
          <dd>{ajuste.almacen.nombre}</dd>
          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="tabular-nums">{formatearDia(ajuste.fecha)}</dd>
          <dt className="text-muted-foreground">Motivo</dt>
          <dd className="whitespace-pre-line">{ajuste.motivo}</dd>
        </dl>
      </Seccion>
      <Lineas ajuste={ajuste} />
      <div>
        <Button variant="ghost" asChild>
          <Link href="/ajustes">Volver a ajustes</Link>
        </Button>
      </div>
    </>
  );
}

function Lineas({ ajuste }: { ajuste: Ajuste }) {
  const conCosto = ajuste.costoTotal !== null;
  const entra = esEntrada(ajuste.tipo);
  return (
    <Seccion
      titulo={entra ? 'Lo que entró' : 'Lo que salió'}
      descripcion={
        conCosto
          ? entra
            ? 'El costo va en soles por la unidad del producto.'
            : 'Las salidas se costean al costo promedio del producto, en soles.'
          : 'En la unidad de cada producto.'
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead>Lote</TableHead>
            <TableHead>Vence</TableHead>
            <TableHead className="text-right">Cantidad</TableHead>
            {conCosto && <TableHead className="text-right">Costo unit.</TableHead>}
            {conCosto && <TableHead className="text-right">Costo</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {ajuste.lineas.map((linea, indice) => (
            <TableRow key={`${linea.productoId}-${String(indice)}`}>
              <TableCell className="tabular-nums">{linea.codigo}</TableCell>
              <TableCell>{linea.descripcion}</TableCell>
              <TableCell className="font-medium">{linea.lote}</TableCell>
              <TableCell className="tabular-nums">
                {linea.vencimiento ? formatearDia(linea.vencimiento) : '—'}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {entra ? '+' : '−'}
                {formatearCantidad(linea.cantidad)} {linea.unidad}
              </TableCell>
              {conCosto && (
                <TableCell className="text-right tabular-nums">
                  {linea.costoUnitario
                    ? `${formatearMonto(linea.costoUnitario, 'PEN')} / ${linea.unidad}`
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
        {conCosto && ajuste.costoTotal && (
          <TableFooter className="tabular-nums">
            <TableRow>
              <TableCell colSpan={6} className="text-right font-semibold">
                Costo total
              </TableCell>
              <TableCell className="text-right font-semibold">
                {formatearMonto(ajuste.costoTotal, 'PEN')}
              </TableCell>
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </Seccion>
  );
}
