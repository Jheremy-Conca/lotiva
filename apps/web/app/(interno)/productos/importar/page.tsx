import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { sesionDePagina } from '@/lib/sesion';
import { ImportarExcel } from '../../../componentes/importar-excel';
import { Encabezado, SinPermiso } from '../../../componentes/marco';

export default async function ImportarProductos() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (
    !sesion.permisos.includes('importaciones.usar') ||
    !sesion.permisos.includes('productos.editar')
  ) {
    return <SinPermiso />;
  }
  return (
    <>
      <Encabezado
        titulo="Importar productos desde Excel"
        descripcion="Registra o actualiza muchos productos a la vez. Sin código es un producto nuevo; con código, se actualiza ese producto."
      >
        <Button variant="outline" asChild>
          <Link href="/productos">
            <ArrowLeft />
            Volver a productos
          </Link>
        </Button>
      </Encabezado>
      <ImportarExcel tipo="productos" />
    </>
  );
}
