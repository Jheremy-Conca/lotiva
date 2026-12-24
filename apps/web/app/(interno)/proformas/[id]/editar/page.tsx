import { configuracionProformasSchema, proformaSchema } from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso, Vacio } from '../../../../componentes/marco';
import { Aviso } from '../../../../componentes/ui';
import { FormularioProforma } from '../../formulario-proforma';
import { puedeEditarProforma } from '../../permisos-proforma';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditarProforma({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proformas.crear')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [respuesta, configuracion] = await Promise.all([
    llamarApi(`/proformas/${id}`),
    llamarApi('/proformas/configuracion'),
  ]);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  const error =
    respuesta.estado !== 200
      ? respuesta.cuerpo
      : configuracion.estado !== 200
        ? configuracion.cuerpo
        : null;
  if (error !== null) {
    return (
      <>
        <Encabezado titulo="Editar proforma" />
        <Aviso tipo="error">{mensajeDeError(error)}</Aviso>
      </>
    );
  }
  const proforma = proformaSchema.parse(respuesta.cuerpo);

  if (!puedeEditarProforma(sesion, proforma)) {
    return (
      <>
        <Encabezado titulo={`Editar proforma ${proforma.numero}`} />
        <Vacio titulo="Esta proforma no se puede editar">
          <p className="mb-3">
            Una proforma anulada, enviada o aceptada ya no se edita. Las demás las edita quien la
            creó o quien tiene permiso para editar proformas de otros vendedores.
          </p>
          <Button variant="outline" asChild>
            <Link href={`/proformas/${proforma.id}`}>Ver la proforma</Link>
          </Button>
        </Vacio>
      </>
    );
  }

  return (
    <>
      <Encabezado
        titulo={`Editar proforma ${proforma.numero}`}
        descripcion="El número y la fecha de emisión no cambian."
      />
      <FormularioProforma
        verStock={sesion.permisos.includes('inventario.ver')}
        proforma={proforma}
        topeDescuento={proforma.descuento.tope}
        configuracion={configuracionProformasSchema.parse(configuracion.cuerpo)}
      />
    </>
  );
}
