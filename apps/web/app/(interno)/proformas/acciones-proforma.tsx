'use client';

import { LARGO_MOTIVO, formatearMonto, type Proforma } from '@lotiva/shared';
import { Ban, BadgeCheck, Send } from 'lucide-react';
import { useId, useState, useTransition, type ReactNode } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import {
  anularProforma,
  aprobarDescuento,
  emitirProforma,
  type EstadoProforma,
} from '../../acciones';

export interface PermisosAcciones {
  emitir: boolean;
  anular: boolean;
  /** Aprobar un descuento sobre el tope (de otro vendedor). */
  aprobarDescuento: boolean;
}

/** Botones para cambiar el estado de una proforma, según lo que la persona puede hacer. */
export function AccionesProforma({
  proforma,
  permisos,
}: {
  proforma: Proforma;
  permisos: PermisosAcciones;
}) {
  const [ocupado, iniciar] = useTransition();
  const ejecutar = (accion: () => Promise<EstadoProforma>, alTerminar?: () => void) => {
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
  const version = { actualizadoEn: proforma.actualizadoEn };
  const porAprobar = proforma.descuento.estado === 'por_aprobar';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {permisos.aprobarDescuento && porAprobar && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={ocupado}>
              <BadgeCheck />
              Aprobar descuento
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Aprobar el descuento de {proforma.numero}?</AlertDialogTitle>
              <AlertDialogDescription>
                {proforma.vendedor.nombre} da hasta {proforma.descuento.maximo} % (el tope es{' '}
                {proforma.descuento.tope} %): descuenta{' '}
                {formatearMonto(proforma.descuentos, proforma.moneda)} a {proforma.cliente.nombre}.
                Quedarás registrado como quien lo aprobó. Si después cambian los productos,
                cantidades, precios o descuentos, habrá que aprobarlo otra vez.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button
                disabled={ocupado}
                onClick={() => {
                  ejecutar(() => aprobarDescuento(proforma.id, version));
                }}
              >
                Sí, aprobar
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {permisos.emitir && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              disabled={ocupado || porAprobar}
              title={porAprobar ? 'Primero hay que aprobar el descuento' : undefined}
            >
              <Send />
              Emitir
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Emitir la proforma {proforma.numero}?</AlertDialogTitle>
              <AlertDialogDescription>
                {proforma.cliente.nombre} · total {formatearMonto(proforma.total, proforma.moneda)}.
                El PDF sale sin marca de agua, listo para el cliente, y sus precios quedan como
                referencia para las próximas proformas de este cliente.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button
                disabled={ocupado}
                onClick={() => {
                  ejecutar(() => emitirProforma(proforma.id, version));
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
          titulo={`¿Anular la proforma ${proforma.numero}?`}
          descripcion="La proforma queda anulada para siempre: no se puede editar, emitir ni deshacer. Se conserva con el motivo."
          confirmar="Sí, anular"
          destructivo
          ocupado={ocupado}
          alConfirmar={(motivo, cerrar) => {
            ejecutar(() => anularProforma(proforma.id, { motivo }), cerrar);
          }}
        />
      )}
    </div>
  );
}

/** Confirmación que pide un motivo. Se queda abierta si la API devuelve un error. */
export function DialogoMotivo({
  boton,
  titulo,
  descripcion,
  confirmar,
  destructivo = false,
  ocupado,
  alConfirmar,
}: {
  boton: ReactNode;
  titulo: string;
  descripcion: string;
  confirmar: string;
  destructivo?: boolean;
  ocupado: boolean;
  alConfirmar: (motivo: string, cerrar: () => void) => void;
}) {
  const id = useId();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);

  return (
    <AlertDialog
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={ocupado}>
          {boton}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <form
          className="grid gap-4"
          onSubmit={(evento) => {
            evento.preventDefault();
            if (motivo.trim().length < 3) {
              setError('Escribe el motivo');
              return;
            }
            alConfirmar(motivo, () => {
              setAbierto(false);
              setMotivo('');
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{titulo}</AlertDialogTitle>
            <AlertDialogDescription>{descripcion}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="grid gap-2">
            <Label htmlFor={id}>Motivo</Label>
            <Textarea
              id={id}
              value={motivo}
              maxLength={LARGO_MOTIVO}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(evento) => {
                setMotivo(evento.target.value);
              }}
            />
            {error && (
              <p id={`${id}-error`} className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <Button
              type="submit"
              variant={destructivo ? 'destructive' : 'default'}
              disabled={ocupado}
            >
              {confirmar}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
