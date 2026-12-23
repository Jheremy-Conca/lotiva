import { configuracionProformasSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioProforma } from '../formulario-proforma';

export default async function NuevaProforma() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proformas.crear')) return <SinPermiso />;

  const { estado, cuerpo } = await llamarApi('/proformas/configuracion');
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Nueva proforma"
        descripcion="Se guarda como borrador. El número y la fecha de emisión se asignan al guardar."
      />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <FormularioProforma configuracion={configuracionProformasSchema.parse(cuerpo)} />
      )}
    </>
  );
}
