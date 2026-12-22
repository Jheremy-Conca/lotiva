import { NOMBRE_SISTEMA } from '@lotiva/shared';

// Página provisional: las pantallas reales llegan en la tarea de interfaz.
export default function Inicio() {
  return (
    <main className="flex min-h-screen items-center justify-center">
      <h1 className="text-2xl font-semibold">{NOMBRE_SISTEMA}</h1>
    </main>
  );
}
