import { preparacionDespachoSchema } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../../componentes/marco';
import { Aviso } from '../../../../componentes/ui';
import { FormularioDespacho } from './formulario-despacho';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DespacharPedido({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('pedidos.despachar')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/pedidos/${id}/despacho`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Preparar despacho" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
        <div>
          <Button variant="ghost" asChild>
            <Link href={`/pedidos/${id}`}>Volver al pedido</Link>
          </Button>
        </div>
      </>
    );
  }
  const preparacion = preparacionDespachoSchema.parse(respuesta.cuerpo);
  return (
    <>
      <Encabezado
        titulo={`Preparar despacho de ${preparacion.pedido.numero}`}
        descripcion={`${preparacion.cliente} · ${preparacion.almacen.nombre}. Se propone primero el lote que vence antes; puedes cambiarlo. Al guardar no sale del stock: queda preparado y sigue reservado.`}
      />
      <FormularioDespacho preparacion={preparacion} />
    </>
  );
}
