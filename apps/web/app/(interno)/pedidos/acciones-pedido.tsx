'use client';

import { formatearMonto, type Pedido } from '@lotiva/shared';
import { Ban, PackageCheck } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { anularPedido, aprobarPedido, type EstadoAccion } from '../../acciones';
import { DialogoMotivo } from '../proformas/acciones-proforma';

/** Aprobar (reserva stock) y anular (la libera). Ambos piden confirmación. */
export function AccionesPedido({ pedido, alcanza }: { pedido: Pedido; alcanza: boolean }) {
  const [ocupado, iniciar] = useTransition();
  const ejecutar = (accion: () => Promise<EstadoAccion>, alTerminar?: () => void) => {
    iniciar(async () => {
      const respuesta = await accion();
      if (respuesta.tipo === 'exito') {
        toast.success(respuesta.mensaje);
        alTerminar?.();
      } else {
        toast.error(respuesta.mensaje);
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {pedido.estado === 'por_aprobar' && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={ocupado || !alcanza}>
              <PackageCheck />
              Aprobar y reservar stock
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Aprobar el pedido {pedido.numero}?</AlertDialogTitle>
              <AlertDialogDescription>
                {pedido.cliente.nombre} · total {formatearMonto(pedido.total, pedido.moneda)}. Se
                reserva su stock en {pedido.almacen.nombre}: ya no podrá usarse para otros pedidos,
                salidas ni transferencias, hasta que se despache o se anule el pedido.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button
                disabled={ocupado}
                onClick={() => {
                  ejecutar(() => aprobarPedido(pedido.id));
                }}
              >
                Sí, aprobar
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      <DialogoMotivo
        boton={
          <>
            <Ban />
            Anular
          </>
        }
        titulo={`¿Anular el pedido ${pedido.numero}?`}
        descripcion={
          pedido.estado === 'aprobado'
            ? 'El pedido queda anulado para siempre y su stock reservado se libera. La proforma vuelve a emitida.'
            : 'El pedido queda anulado para siempre. La proforma vuelve a emitida.'
        }
        confirmar="Sí, anular"
        destructivo
        ocupado={ocupado}
        alConfirmar={(motivo, cerrar) => {
          ejecutar(() => anularPedido(pedido.id, { motivo }), cerrar);
        }}
      />
    </div>
  );
}
