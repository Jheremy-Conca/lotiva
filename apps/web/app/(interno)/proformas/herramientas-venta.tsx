'use client';

import { Copy, MessageCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { duplicarProforma } from '../../acciones';

/** Crea un borrador con los mismos productos y el último precio del cliente, y lo abre. */
export function DuplicarProforma({ proformaId }: { proformaId: string }) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={ocupado}
      onClick={() => {
        iniciar(async () => {
          const respuesta = await duplicarProforma(proformaId);
          if (respuesta.tipo === 'exito' && respuesta.proformaId) {
            toast.success(`${respuesta.mensaje}. Revisa cantidades y precios.`);
            router.push(`/proformas/${respuesta.proformaId}/editar`);
          } else {
            toast.error(respuesta.mensaje);
          }
        });
      }}
    >
      <Copy />
      {ocupado ? 'Duplicando…' : 'Duplicar'}
    </Button>
  );
}

/**
 * Copia un mensaje listo para pegar en WhatsApp junto con el PDF. No envía nada: lo envía
 * la persona desde su propio WhatsApp.
 */
export function CopiarMensaje({ texto }: { texto: string }) {
  return (
    <Button
      variant="outline"
      onClick={() => {
        navigator.clipboard.writeText(texto).then(
          () => toast.success('Mensaje copiado: pégalo en WhatsApp con el PDF'),
          () => toast.error('No se pudo copiar. Selecciona el texto y cópialo a mano'),
        );
      }}
    >
      <MessageCircle />
      Copiar mensaje
    </Button>
  );
}
