import { ordenCompraSchema } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso, Vacio } from '../../../../componentes/marco';
import { Aviso } from '../../../../componentes/ui';
import { datosFormularioOrden } from '../../datos-formulario';
import { FormularioOrden } from '../../formulario-orden';
import { puedeEditarOrden } from '../../permisos-orden';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarOrden({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('ordenes_compra.editar')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [respuesta, datos] = await Promise.all([
    llamarApi(`/ordenes-compra/${id}`),
    datosFormularioOrden(),
  ]);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  const error =
    respuesta.estado !== 200
      ? mensajeDeError(respuesta.cuerpo)
      : 'error' in datos
        ? datos.error
        : null;
  if (error !== null || 'error' in datos) {
    return (
      <>
        <Encabezado titulo="Editar orden de compra" />
        <Aviso tipo="error">{error}</Aviso>
      </>
    );
  }
  const orden = ordenCompraSchema.parse(respuesta.cuerpo);

  if (!puedeEditarOrden(sesion, orden)) {
    return (
      <>
        <Encabezado titulo={`Editar orden ${orden.numero}`} />
        <Vacio titulo="Esta orden ya no se puede editar">
          <p className="mb-3">Una orden anulada o con productos recibidos ya no se edita.</p>
          <Button variant="outline" asChild>
            <Link href={`/ordenes-compra/${orden.id}`}>Ver la orden</Link>
          </Button>
        </Vacio>
      </>
    );
  }

  return (
    <>
      <Encabezado
        titulo={`Editar orden ${orden.numero}`}
        descripcion="El número y la fecha no cambian."
      />
      <FormularioOrden orden={orden} almacenes={datos.almacenes} tasaIgv={datos.tasaIgv} />
    </>
  );
}
