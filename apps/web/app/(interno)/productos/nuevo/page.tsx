import { respuestaCategoriasSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioProducto } from '../formulario-producto';

export default async function NuevoProducto() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('productos.editar')) return <SinPermiso />;

  const { estado, cuerpo } = await llamarApi('/categorias');
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado titulo="Nuevo producto" />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <FormularioProducto
          categorias={respuestaCategoriasSchema.parse(cuerpo).filter((c) => c.activa)}
        />
      )}
    </>
  );
}
