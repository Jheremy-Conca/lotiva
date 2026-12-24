'use client';

import type { Despacho } from '@lotiva/shared';
import { Ban, PencilLine, Truck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { anularDespacho, despacharDespacho, type EstadoDespacho } from '../../../acciones';
import { DialogoMotivo } from '../../proformas/acciones-proforma';

/** Un despacho preparado se corrige, se anula o se despacha (sale del stock). */
export function AccionesDespacho({ despacho }: { despacho: Despacho }) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  const ejecutar = (accion: () => Promise<EstadoDespacho>, alTerminar?: () => void) => {
    iniciar(async () => {
      const respuesta = await accion();
      if (respuesta.tipo === 'exito') {
        toast.success(respuesta.mensaje);
        alTerminar?.();
        router.refresh();
      } else {
        toast.error(respuesta.mensaje);
      }
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button disabled={ocupado}>
            <Truck />
            Despachar (sale del stock)
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Despachar {despacho.numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              La mercadería sale de {despacho.almacen.nombre} y queda en el kardex. No se puede
              deshacer. Si un lote venció desde que se preparó, no sale: habrá que corregirlo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button
              disabled={ocupado}
              onClick={() => {
                ejecutar(() => despacharDespacho(despacho.id));
              }}
            >
              Sí, despachar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="outline" asChild>
        <Link href={`/despachos/${despacho.id}/corregir`}>
          <PencilLine />
          Corregir
        </Link>
      </Button>
      <DialogoMotivo
        boton={
          <>
            <Ban />
            Anular
          </>
        }
        titulo={`¿Anular el despacho ${despacho.numero}?`}
        descripcion="El despacho queda anulado para siempre. No sale nada del stock y lo del pedido sigue reservado."
        confirmar="Sí, anular"
        destructivo
        ocupado={ocupado}
        alConfirmar={(motivo, cerrar) => {
          ejecutar(() => anularDespacho(despacho.id, { motivo }), cerrar);
        }}
      />
    </div>
  );
}
