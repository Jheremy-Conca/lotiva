'use client';

import { Boton, PantallaCentrada } from './componentes/ui';

export default function ErrorPagina({ reset }: { reset: () => void }) {
  return (
    <PantallaCentrada titulo="Algo salió mal">
      <p className="mb-4 text-sm text-muted-foreground">
        No se pudo cargar esta pantalla. Revisa tu conexión y vuelve a intentarlo.
      </p>
      <Boton onClick={reset}>Reintentar</Boton>
    </PantallaCentrada>
  );
}
