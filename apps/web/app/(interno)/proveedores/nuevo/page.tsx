import { redirect } from 'next/navigation';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { FormularioProveedor } from '../formulario-proveedor';

export default async function NuevoProveedor() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proveedores.editar')) return <SinPermiso />;

  return (
    <>
      <Encabezado titulo="Nuevo proveedor" />
      <FormularioProveedor />
    </>
  );
}
