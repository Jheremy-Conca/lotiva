import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { sesionDePagina } from '@/lib/sesion';
import { ImportarExcel } from '../../../componentes/importar-excel';
import { Encabezado, SinPermiso } from '../../../componentes/marco';

export default async function ImportarClientes() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (
    !sesion.permisos.includes('importaciones.usar') ||
    !sesion.permisos.includes('clientes.editar')
  ) {
    return <SinPermiso />;
  }
  return (
    <>
      <Encabezado
        titulo="Importar clientes desde Excel"
        descripcion="Registra o actualiza muchos clientes a la vez. Si el RUC o DNI ya existe, se actualiza ese cliente."
      >
        <Button variant="outline" asChild>
          <Link href="/clientes">
            <ArrowLeft />
            Volver a clientes
          </Link>
        </Button>
      </Encabezado>
      <ImportarExcel tipo="clientes" />
    </>
  );
}
