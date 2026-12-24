'use client';

import type { Almacen, Proforma } from '@lotiva/shared';
import { ClipboardCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { crearPedido } from '../../acciones';

/**
 * Cuando el cliente acepta la proforma: crea su pedido en un almacén. El pedido todavía no
 * reserva stock; eso pasa al aprobarlo.
 */
export function CrearPedido({ proforma, almacenes }: { proforma: Proforma; almacenes: Almacen[] }) {
  const router = useRouter();
  const activos = almacenes.filter((a) => a.activo);
  const [abierto, setAbierto] = useState(false);
  const [almacenId, setAlmacenId] = useState(activos[0]?.id ?? '');
  const [nota, setNota] = useState('');
  const [idSolicitud, setIdSolicitud] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();

  return (
    <AlertDialog
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        setError(null);
        // Cada vez que se abre es una solicitud nueva; repetir el envío no duplica.
        if (valor) setIdSolicitud(crypto.randomUUID());
      }}
    >
      <AlertDialogTrigger asChild>
        <Button>
          <ClipboardCheck />
          Crear pedido
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (!almacenId) {
              setError('Elige el almacén');
              return;
            }
            iniciar(async () => {
              const respuesta = await crearPedido({
                proformaId: proforma.id,
                almacenId,
                nota,
                idSolicitud,
              });
              if (respuesta.tipo === 'exito' && respuesta.pedidoId) {
                toast.success(respuesta.mensaje);
                router.push(`/pedidos/${respuesta.pedidoId}`);
              } else {
                setError(respuesta.mensaje);
              }
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>¿Crear el pedido de la proforma {proforma.numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              Úsalo cuando {proforma.cliente.nombre} acepte la proforma. El pedido copia sus
              productos y precios; el stock se reserva cuando se aprueba.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="pedido-almacen">Almacén del que saldrá</Label>
            <Select value={almacenId} onValueChange={setAlmacenId}>
              <SelectTrigger id="pedido-almacen" className="w-full">
                <SelectValue placeholder="Elige el almacén" />
              </SelectTrigger>
              <SelectContent>
                {activos.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pedido-nota">Nota (opcional)</Label>
            <Textarea
              id="pedido-nota"
              maxLength={300}
              value={nota}
              onChange={(evento) => {
                setNota(evento.target.value);
              }}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={ocupado}>
              Sí, crear pedido
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
