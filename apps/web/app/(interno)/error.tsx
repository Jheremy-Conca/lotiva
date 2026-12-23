'use client';

import { RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Aviso } from '../componentes/ui';

/** Si una pantalla interna falla: aviso y botón para volver a intentarlo, sin perder el menú. */
export default function ErrorInterno({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-2">
      <Aviso tipo="error">
        No se pudo cargar esta pantalla. Revisa tu conexión y vuelve a intentarlo.
      </Aviso>
      <Button variant="outline" onClick={reset}>
        <RotateCw />
        Reintentar
      </Button>
    </div>
  );
}
