import { redirect } from 'next/navigation';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { datosFormularioOrden } from '../datos-formulario';
import { FormularioOrden } from '../formulario-orden';

export default async function NuevaOrden() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('ordenes_compra.editar')) return <SinPermiso />;

  const datos = await datosFormularioOrden();
  return (
    <>
      <Encabezado
        titulo="Nueva orden de compra"
        descripcion="Se guarda como borrador. El número y la fecha se asignan al guardar."
      />
      {'error' in datos ? (
        <Aviso tipo="error">{datos.error}</Aviso>
      ) : (
        <FormularioOrden almacenes={datos.almacenes} tasaIgv={datos.tasaIgv} />
      )}
    </>
  );
}
