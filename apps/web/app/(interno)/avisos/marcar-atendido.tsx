'use client';

import type { TipoAvisoAtendible } from '@lotiva/shared';
import { Check } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { marcarAvisoAtendido } from '../../acciones';

/** Para cuando el cliente respondió por otro medio: el aviso no vuelve a salir. */
export function MarcarAtendido({ tipo, id }: { tipo: TipoAvisoAtendible; id: string }) {
  const [ocupado, iniciar] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={ocupado}
      onClick={() => {
        iniciar(async () => {
          const respuesta = await marcarAvisoAtendido({ tipo, id });
          if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
          else toast.error(respuesta.mensaje);
        });
      }}
    >
      <Check />
      Ya lo atendí
    </Button>
  );
}
