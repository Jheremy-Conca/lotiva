import { respuestaCategoriasSchema } from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FilaCategoria, NuevaCategoria } from './categorias-cliente';

export default async function Categorias() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('productos.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('productos.editar');

  const { estado, cuerpo } = await llamarApi('/categorias');
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Categorías de productos"
        descripcion="Cada empresa define las suyas. No se borran: se desactivan."
      >
        <Button variant="ghost" asChild>
          <Link href="/productos">Volver a productos</Link>
        </Button>
      </Encabezado>
      <Seccion titulo="Categorías">
        {puedeEditar && <NuevaCategoria />}
        {estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
        ) : (
          (() => {
            const categorias = respuestaCategoriasSchema.parse(cuerpo);
            if (categorias.length === 0) {
              return <Vacio titulo="Todavía no hay categorías">Son opcionales.</Vacio>;
            }
            return (
              <ul className="divide-y rounded-lg border">
                {categorias.map((categoria) => (
                  <FilaCategoria
                    key={JSON.stringify(categoria)}
                    categoria={categoria}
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
