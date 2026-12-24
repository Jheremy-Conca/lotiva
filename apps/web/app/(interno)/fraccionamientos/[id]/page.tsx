import { formatearCantidad, formatearMonto, fraccionamientoSchema } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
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

export default async function FichaFraccionamiento({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/fraccionamientos/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Fraccionamiento" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const f = fraccionamientoSchema.parse(respuesta.cuerpo);
  const u = f.producto.unidad;
  const cantidad = (valor: string) => `${formatearCantidad(valor)} ${u}`;

  return (
    <>
      <Encabezado
        titulo={`Fraccionamiento ${f.numero}`}
        descripcion={`${f.producto.codigo} ${f.producto.descripcion}, lote ${f.lote}`}
      />
      <Aviso tipo="exito">
        Registrado por {f.creadoPor.nombre} el {formatoMomento.format(new Date(f.creadoEn))}. El
        lote {f.lote} quedó con {cantidad(f.stockDespues)} en {f.almacen.nombre}.
      </Aviso>
      <Seccion titulo="Datos del fraccionamiento">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
          <dt className="text-muted-foreground">Almacén</dt>
          <dd>{f.almacen.nombre}</dd>
          <dt className="text-muted-foreground">Fecha</dt>
          <dd className="tabular-nums">{formatearDia(f.fecha)}</dd>
          <dt className="text-muted-foreground">Producto</dt>
          <dd>
            {f.producto.codigo} {f.producto.descripcion}
          </dd>
          <dt className="text-muted-foreground">Lote</dt>
          <dd>
            <span className="font-medium">{f.lote}</span>
            {f.vencimiento ? ` (vence ${formatearDia(f.vencimiento)})` : ''}
          </dd>
          <dt className="text-muted-foreground">Envases armados</dt>
          <dd className="tabular-nums">
            {f.envases.toLocaleString('es-PE')} {f.presentacion} de {cantidad(f.contenido)} ={' '}
            {cantidad(f.enEnvases)}
          </dd>
          <dt className="text-muted-foreground">Merma</dt>
          <dd className="tabular-nums">
            {cantidad(f.merma)}
            {f.costoMerma !== null
              ? ` (${formatearMonto(f.costoMerma, 'PEN')} al costo promedio)`
              : ''}
          </dd>
          <dt className="text-muted-foreground">Stock del lote</dt>
          <dd className="tabular-nums">
            {cantidad(f.stockAntes)} → {cantidad(f.stockDespues)}
          </dd>
          <dt className="text-muted-foreground">Nota</dt>
          <dd className="whitespace-pre-line">{f.nota ?? '—'}</dd>
        </dl>
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/fraccionamientos">Volver a fraccionamiento</Link>
        </Button>
      </div>
    </>
  );
}
