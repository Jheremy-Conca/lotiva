import { PantallaCentrada } from '../componentes/ui';
import { FormularioContrasena } from './formulario';

export default async function CrearContrasena({
  searchParams,
}: {
  searchParams: Promise<{ bienvenida?: string }>;
}) {
  const { bienvenida } = await searchParams;
  return (
    <PantallaCentrada
      titulo={
        bienvenida ? 'Te damos la bienvenida: crea tu contraseña' : 'Crea una contraseña nueva'
      }
    >
      <FormularioContrasena />
    </PantallaCentrada>
  );
}
