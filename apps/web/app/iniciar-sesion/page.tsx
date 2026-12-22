import { NOMBRE_SISTEMA } from '@lotiva/shared';
import { PantallaCentrada } from '../componentes/ui';
import { FormularioInicioSesion } from './formulario';

const AVISOS: Record<string, string> = {
  enlace: 'El enlace venció o ya se usó. Pide uno nuevo.',
};

export default async function IniciarSesion({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string }>;
}) {
  const { aviso } = await searchParams;
  return (
    <PantallaCentrada titulo={`Iniciar sesión en ${NOMBRE_SISTEMA}`}>
      <FormularioInicioSesion aviso={(aviso && AVISOS[aviso]) ?? null} />
    </PantallaCentrada>
  );
}
