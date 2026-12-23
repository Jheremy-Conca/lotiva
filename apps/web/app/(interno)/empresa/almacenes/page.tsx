import { respuestaAlmacenesSchema } from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FilaAlmacen, NuevoAlmacen } from './almacenes-cliente';

export default async function Almacenes() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('empresa.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('almacenes.editar');

  const { estado, cuerpo } = await llamarApi('/almacenes');
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Almacenes"
        descripcion="Lugares donde la empresa guarda su stock. No se borran: se desactivan."
      >
        <Button variant="ghost" asChild>
          <Link href="/empresa">Volver a empresa</Link>
        </Button>
      </Encabezado>
      <Seccion titulo="Almacenes">
        {puedeEditar && <NuevoAlmacen />}
        {estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
        ) : (
          (() => {
            const almacenes = respuestaAlmacenesSchema.parse(cuerpo);
            if (almacenes.length === 0) {
              return (
                <Vacio titulo="Todavía no hay almacenes">
                  {puedeEditar ? 'Crea el primero arriba.' : 'Pídele al administrador que lo cree.'}
                </Vacio>
              );
            }
            return (
              <ul className="divide-y rounded-lg border">
                {almacenes.map((almacen) => (
                  <FilaAlmacen
                    key={JSON.stringify(almacen)}
                    almacen={almacen}
                    puedeEditar={puedeEditar}
                  />
                ))}
              </ul>
            );
          })()
        )}
      </Seccion>
    </>
  );
}
