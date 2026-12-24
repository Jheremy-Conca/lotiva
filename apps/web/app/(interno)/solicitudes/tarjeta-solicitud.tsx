'use client';

import {
  ETIQUETAS_ESTADOS_PROFORMA,
  ETIQUETAS_ESTADOS_SOLICITUD,
  LARGO_MOTIVO_CIERRE,
  LARGO_PROXIMA_ACCION,
  formatearMonto,
  type Moneda,
  type ProformaResumen,
  type Solicitud,
} from '@lotiva/shared';
import { CalendarClock, FilePlus2, Phone, Send, ThumbsDown, ThumbsUp } from 'lucide-react';
import Link from 'next/link';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatearDia } from '@/lib/formato';
import { cn } from '@/lib/utils';
import { buscarProformasEmitidas, cambiarSolicitud, type EstadoAccion } from '../../acciones';
import { DialogoMotivo } from '../proformas/acciones-proforma';
import { FechaRapida } from './fecha-rapida';

/** Una solicitud de la bandeja, con sus acciones. En el celular, los botones ocupan el ancho. */
export function TarjetaSolicitud({
  solicitud: s,
  hoy,
  mostrarVendedor,
  puedeCotizar,
}: {
  solicitud: Solicitud;
  hoy: string;
  mostrarVendedor: boolean;
  puedeCotizar: boolean;
}) {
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
  const abierta = s.urgencia !== null;

  return (
    <li
      aria-label={`Solicitud de ${s.cliente.nombre}`}
      className={cn(
        'grid gap-3 rounded-lg border p-4',
        s.urgencia === 'atrasada' && 'border-destructive/50 bg-destructive/5',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium">{s.cliente.nombre}</p>
          <p className="text-sm text-muted-foreground">
            {s.cliente.numeroDocumento}
            {s.cliente.telefono && (
              <>
                {' · '}
                <a
                  href={`tel:${s.cliente.telefono.replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
                >
                  <Phone className="size-3.5" aria-hidden />
                  {s.cliente.telefono}
                </a>
              </>
            )}
            {mostrarVendedor && ` · ${s.vendedor.nombre}`}
          </p>
        </div>
        <Urgencia solicitud={s} hoy={hoy} />
      </div>

      <p className="text-sm whitespace-pre-line">{s.mensaje}</p>

      {abierta && s.proximaAccion && s.proximaFecha && (
        <p className="flex items-center gap-2 text-sm">
          <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
          <span>
            <span className="font-medium">{s.proximaAccion}</span>
            <span className="text-muted-foreground"> · {formatearDia(s.proximaFecha)}</span>
          </span>
        </p>
      )}
      {s.proforma && (
        <p className="text-sm">
          Proforma{' '}
          <Link
            href={`/proformas/${s.proforma.id}`}
            className="font-medium tabular-nums underline-offset-4 hover:underline"
          >
            {s.proforma.numero}
          </Link>{' '}
          <span className="text-muted-foreground">
            · {formatearMonto(s.proforma.total, s.proforma.moneda as Moneda)}
          </span>
        </p>
      )}
      {s.cierre && (
        <p className="text-sm text-muted-foreground">
          {ETIQUETAS_ESTADOS_SOLICITUD[s.estado]} por {s.cierre.por.nombre}
          {s.cierre.motivo && ` · ${s.cierre.motivo}`}
        </p>
      )}

      {abierta && (
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {puedeCotizar && s.estado === 'por_cotizar' && (
            <Button asChild>
              <Link href={`/proformas/nueva?clienteId=${s.cliente.id}`}>
                <FilePlus2 />
                Cotizar
              </Link>
            </Button>
          )}
          <MarcarEnviada solicitud={s} ocupado={ocupado} ejecutar={ejecutar} />
          <Reprogramar solicitud={s} ocupado={ocupado} ejecutar={ejecutar} />
          <Ganar solicitud={s} ocupado={ocupado} ejecutar={ejecutar} />
          <DialogoMotivo
            boton={
              <>
                <ThumbsDown />
                Perdida
              </>
            }
            titulo={`¿Se perdió la solicitud de ${s.cliente.nombre}?`}
            descripcion="Sale de la bandeja y queda en «Perdidas» con el motivo. No se puede reabrir."
            confirmar="Sí, marcar perdida"
            destructivo
            ocupado={ocupado}
            alConfirmar={(motivo, cerrar) => {
              ejecutar(() => cambiarSolicitud(s.id, 'perder', { motivo }), cerrar);
            }}
          />
        </div>
      )}
    </li>
  );
}

function Urgencia({ solicitud: s, hoy }: { solicitud: Solicitud; hoy: string }) {
  if (s.urgencia === 'atrasada' && s.proximaFecha) {
    const dias = Math.round(
      (new Date(`${hoy}T00:00:00Z`).getTime() - new Date(`${s.proximaFecha}T00:00:00Z`).getTime()) /
        86_400_000,
    );
    return (
      <Badge variant="destructive">Atrasada {dias === 1 ? '1 día' : `${String(dias)} días`}</Badge>
    );
  }
  if (s.urgencia === 'hoy') return <Badge>Hoy</Badge>;
  return <Badge variant="outline">{ETIQUETAS_ESTADOS_SOLICITUD[s.estado]}</Badge>;
}

type Ejecutar = (accion: () => Promise<EstadoAccion>, alTerminar?: () => void) => void;

/** Diálogo con un formulario; se queda abierto si la API devuelve un error. */
function Dialogo({
  boton,
  titulo,
  descripcion,
  confirmar,
  ocupado,
  alAbrir,
  alConfirmar,
  children,
}: {
  boton: ReactNode;
  titulo: string;
  descripcion: string;
  confirmar: string;
  ocupado: boolean;
  alAbrir?: () => void;
  alConfirmar: (cerrar: () => void) => void;
  children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <AlertDialog
      open={abierto}
      onOpenChange={(valor) => {
        setAbierto(valor);
        if (valor) alAbrir?.();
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
            alConfirmar(() => {
              setAbierto(false);
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{titulo}</AlertDialogTitle>
            <AlertDialogDescription>{descripcion}</AlertDialogDescription>
          </AlertDialogHeader>
          {children}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancelar</AlertDialogCancel>
            <Button type="submit" disabled={ocupado}>
              {confirmar}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Reprogramar({
  solicitud: s,
  ocupado,
  ejecutar,
}: {
  solicitud: Solicitud;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  const id = useId();
  const [accion, setAccion] = useState(s.proximaAccion ?? '');
  const [fecha, setFecha] = useState('');
  return (
    <Dialogo
      boton={
        <>
          <CalendarClock />
          Reprogramar
        </>
      }
      titulo="Próxima acción"
      descripcion={`Qué harás con ${s.cliente.nombre} y cuándo. Siempre lleva fecha.`}
      confirmar="Guardar"
      ocupado={ocupado}
      alConfirmar={(cerrar) => {
        ejecutar(
          () =>
            cambiarSolicitud(s.id, 'seguimiento', { proximaAccion: accion, proximaFecha: fecha }),
          cerrar,
        );
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-accion`}>Acción</Label>
        <Input
          id={`${id}-accion`}
          maxLength={LARGO_PROXIMA_ACCION}
          value={accion}
          onChange={(evento) => {
            setAccion(evento.target.value);
          }}
        />
      </div>
      <FechaRapida id={`${id}-fecha`} valor={fecha} cambiar={setFecha} />
    </Dialogo>
  );
}

function MarcarEnviada({
  solicitud: s,
  ocupado,
  ejecutar,
}: {
  solicitud: Solicitud;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  const id = useId();
  const [proformas, setProformas] = useState<ProformaResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegida, setElegida] = useState(s.proforma?.id ?? '');
  return (
    <Dialogo
      boton={
        <>
          <Send />
          {s.estado === 'enviada' ? 'Otra proforma' : 'Enviada'}
        </>
      }
      titulo="¿Qué proforma le enviaste?"
      descripcion={`Proformas emitidas a ${s.cliente.nombre}. La próxima acción queda: preguntar si acepta, en 2 días.`}
      confirmar="Marcar enviada"
      ocupado={ocupado}
      alAbrir={() => {
        setProformas(null);
        setError(null);
        void buscarProformasEmitidas(s.cliente.numeroDocumento).then((respuesta) => {
          if (respuesta.tipo === 'error') {
            setError(respuesta.mensaje);
            return;
          }
          const delCliente = respuesta.elementos.filter((p) => p.cliente.id === s.cliente.id);
          setProformas(delCliente);
          if (!elegida && delCliente[0]) setElegida(delCliente[0].id);
        });
      }}
      alConfirmar={(cerrar) => {
        if (!elegida) {
          setError('Elige la proforma');
          return;
        }
        ejecutar(() => cambiarSolicitud(s.id, 'proforma', { proformaId: elegida }), cerrar);
      }}
    >
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!proformas && !error && <p className="text-sm text-muted-foreground">Buscando proformas…</p>}
      {proformas?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Este cliente no tiene proformas emitidas. Cotízale y emite la proforma primero.
        </p>
      )}
      {proformas && proformas.length > 0 && (
        <fieldset className="grid max-h-64 gap-2 overflow-y-auto">
          <legend className="sr-only">Proforma</legend>
          {proformas.map((p) => (
            <label
              key={p.id}
              htmlFor={`${id}-${p.id}`}
              className="flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm has-checked:border-primary"
            >
              <input
                id={`${id}-${p.id}`}
                type="radio"
                name={`${id}-proforma`}
                value={p.id}
                checked={elegida === p.id}
                onChange={() => {
                  setElegida(p.id);
                }}
              />
              <span className="font-medium tabular-nums">{p.numero}</span>
              <span className="text-muted-foreground">
                {formatearDia(p.fechaEmision)} · {ETIQUETAS_ESTADOS_PROFORMA[p.estado]}
              </span>
              <span className="ml-auto tabular-nums">{formatearMonto(p.total, p.moneda)}</span>
            </label>
          ))}
        </fieldset>
      )}
    </Dialogo>
  );
}

function Ganar({
  solicitud: s,
  ocupado,
  ejecutar,
}: {
  solicitud: Solicitud;
  ocupado: boolean;
  ejecutar: Ejecutar;
}) {
  const id = useId();
  const [nota, setNota] = useState('');
  return (
    <Dialogo
      boton={
        <>
          <ThumbsUp />
          Ganada
        </>
      }
      titulo={`¿${s.cliente.nombre} aceptó?`}
      descripcion="Sale de la bandeja y queda en «Ganadas». El pedido se crea desde la proforma emitida."
      confirmar="Sí, ganada"
      ocupado={ocupado}
      alConfirmar={(cerrar) => {
        ejecutar(() => cambiarSolicitud(s.id, 'ganar', { nota }), cerrar);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor={`${id}-nota`}>Nota (opcional)</Label>
        <Textarea
          id={`${id}-nota`}
          maxLength={LARGO_MOTIVO_CIERRE}
          value={nota}
          onChange={(evento) => {
            setNota(evento.target.value);
          }}
        />
      </div>
    </Dialogo>
  );
}
