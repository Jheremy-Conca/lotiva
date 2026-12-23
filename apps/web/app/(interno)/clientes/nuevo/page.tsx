import { respuestaVendedoresSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioCliente } from '../formulario-cliente';

export default async function NuevoCliente() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('clientes.editar')) return <SinPermiso />;

  const { estado, cuerpo } = await llamarApi('/clientes/vendedores');
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado titulo="Nuevo cliente" />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <FormularioCliente vendedores={respuestaVendedoresSchema.parse(cuerpo)} />
      )}
    </>
  );
}
