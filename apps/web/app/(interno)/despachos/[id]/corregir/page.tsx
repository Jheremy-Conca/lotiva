import { despachoSchema, preparacionDespachoSchema } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../../componentes/marco';
import { Aviso } from '../../../../componentes/ui';
import { FormularioDespacho } from '../../../pedidos/[id]/despachar/formulario-despacho';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CorregirDespacho({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('pedidos.despachar')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [respuesta, ficha] = await Promise.all([
    llamarApi(`/despachos/${id}/preparacion`),
    llamarApi(`/despachos/${id}`),
  ]);
  if (respuesta.estado === 401 || ficha.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404 || ficha.estado === 404) notFound();
  if (respuesta.estado !== 200 || ficha.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Corregir despacho" />
        <Aviso tipo="error">
          {mensajeDeError(respuesta.estado !== 200 ? respuesta.cuerpo : ficha.cuerpo)}
        </Aviso>
        <div>
          <Button variant="ghost" asChild>
            <Link href={`/despachos/${id}`}>Volver al despacho</Link>
          </Button>
        </div>
      </>
    );
  }
  const preparacion = preparacionDespachoSchema.parse(respuesta.cuerpo);
  const despacho = despachoSchema.parse(ficha.cuerpo);
  return (
    <>
      <Encabezado
        titulo={`Corregir ${despacho.numero}`}
        descripcion={`${preparacion.cliente} · pedido ${preparacion.pedido.numero} · ${preparacion.almacen.nombre}. Sigue preparado: todavía no sale del stock.`}
      />
      <FormularioDespacho preparacion={preparacion} notaInicial={despacho.nota ?? ''} />
    </>
  );
}
