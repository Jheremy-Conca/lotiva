import { respuestaAlmacenesSchema } from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso, Vacio } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioTransferencia } from '../formulario-transferencia';

export default async function NuevaTransferencia() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.mover')) return <SinPermiso />;

  const respuesta = await llamarApi('/almacenes');
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  const almacenes =
    respuesta.estado === 200
      ? respuestaAlmacenesSchema.parse(respuesta.cuerpo).filter((a) => a.activo)
      : [];
  return (
    <>
      <Encabezado
        titulo="Nueva transferencia"
        descripcion="El número y la fecha se asignan al registrar."
      />
      {respuesta.estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      ) : almacenes.length < 2 ? (
        <Vacio titulo="Hacen falta dos almacenes activos para transferir">
          {sesion.permisos.includes('almacenes.editar') ? (
            <Link className="underline" href="/empresa/almacenes">
              Crea otro almacén
            </Link>
          ) : (
            'Pide a un administrador que cree otro almacén.'
          )}
        </Vacio>
      ) : (
        <FormularioTransferencia almacenes={almacenes} />
      )}
    </>
  );
}
