'use client';

import { formatearMonto, type OrdenCompra } from '@lotiva/shared';
import { Ban, Send } from 'lucide-react';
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
import { anularOrdenCompra, emitirOrdenCompra, type EstadoOrdenCompra } from '../../acciones';
import { DialogoMotivo } from '../proformas/acciones-proforma';

/** Emitir y anular, según lo que la persona puede hacer. */
export function AccionesOrden({
  orden,
  permisos,
}: {
  orden: OrdenCompra;
  permisos: { emitir: boolean; anular: boolean };
}) {
  const [ocupado, iniciar] = useTransition();
  const ejecutar = (accion: () => Promise<EstadoOrdenCompra>, alTerminar?: () => void) => {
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
      {permisos.emitir && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={ocupado}>
              <Send />
              Emitir
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Emitir la orden {orden.numero}?</AlertDialogTitle>
              <AlertDialogDescription>
                {orden.proveedor.nombre} · total {formatearMonto(orden.total, orden.moneda)}. La
                orden queda lista para enviarla al proveedor y para recibirla en{' '}
                {orden.almacen.nombre}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button
                disabled={ocupado}
                onClick={() => {
                  ejecutar(() =>
                    emitirOrdenCompra(orden.id, { actualizadoEn: orden.actualizadoEn }),
                  );
                }}
              >
                Sí, emitir
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {permisos.anular && (
        <DialogoMotivo
          boton={
            <>
              <Ban />
              Anular
            </>
          }
          titulo={`¿Anular la orden ${orden.numero}?`}
          descripcion="La orden queda anulada para siempre: no se puede editar, emitir, recibir ni deshacer. Se conserva con el motivo."
          confirmar="Sí, anular"
          destructivo
          ocupado={ocupado}
          alConfirmar={(motivo, cerrar) => {
            ejecutar(() => anularOrdenCompra(orden.id, { motivo }), cerrar);
          }}
        />
      )}
    </div>
  );
}
