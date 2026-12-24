'use client';

import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  LARGO_MENSAJE_SOLICITUD,
  LARGO_PROXIMA_ACCION,
  type ClienteResumen,
} from '@lotiva/shared';
import { Plus } from 'lucide-react';
import { useId, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { buscarClientesParaProforma, crearSolicitud } from '../../acciones';
import { Aviso, Seccion } from '../../componentes/ui';
import { Buscador } from '../proformas/buscador';
import { FechaRapida } from './fecha-rapida';

/**
 * Registrar una solicitud en segundos: cliente, Enter, mensaje, Ctrl+Enter. La próxima acción
 * ("Cotizar", hoy) y el vendedor se pueden cambiar, pero no hace falta.
 */
export function NuevaSolicitud({
  vendedores,
  usuarioId,
}: {
  vendedores: { id: string; nombre: string }[];
  usuarioId: string;
}) {
  const id = useId();
  const [cliente, setCliente] = useState<ClienteResumen | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [proximaAccion, setProximaAccion] = useState('');
  const [proximaFecha, setProximaFecha] = useState('');
  const [vendedorId, setVendedorId] = useState(usuarioId);
  const [error, setError] = useState<string | null>(null);
  // Un id por solicitud: si se envía dos veces (doble clic, red lenta), no se duplica.
  const [idSolicitud, setIdSolicitud] = useState(() => crypto.randomUUID());
  const [ocupado, iniciar] = useTransition();
  const campoMensaje = useRef<HTMLTextAreaElement>(null);
  const buscadorCliente = useRef<HTMLInputElement>(null);

  const guardar = () => {
    if (!cliente) {
      setError('Elige el cliente');
      buscadorCliente.current?.focus();
      return;
    }
    if (mensaje.trim().length < 2) {
      setError('Escribe lo que pidió el cliente');
      campoMensaje.current?.focus();
      return;
    }
    setError(null);
    iniciar(async () => {
      const respuesta = await crearSolicitud({
        clienteId: cliente.id,
        mensaje,
        proximaAccion,
        proximaFecha,
        vendedorId: vendedorId === usuarioId ? '' : vendedorId,
        idSolicitud,
      });
      if (respuesta.tipo === 'exito') {
        toast.success(respuesta.mensaje);
        setCliente(null);
        setMensaje('');
        setProximaAccion('');
        setProximaFecha('');
        setIdSolicitud(crypto.randomUUID());
        setTimeout(() => buscadorCliente.current?.focus(), 0);
      } else {
        setError(respuesta.mensaje);
      }
    });
  };

  return (
    <Seccion titulo="Nueva solicitud">
      <form
        aria-label="Nueva solicitud"
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault();
          guardar();
        }}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
            evento.preventDefault();
            guardar();
          }
        }}
      >
        {error && <Aviso tipo="error">{error}</Aviso>}
        <div className="grid gap-4 md:grid-cols-2">
          {cliente ? (
            <div className="grid gap-2">
              <Label htmlFor={`${id}-cliente`}>Cliente</Label>
              <div className="flex flex-wrap items-center gap-2">
                <p
                  id={`${id}-cliente`}
                  className="min-h-9 flex-1 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="font-medium">{cliente.nombre}</span>{' '}
                  <span className="text-muted-foreground">
                    {ETIQUETAS_TIPOS_DOCUMENTO[cliente.tipoDocumento]} {cliente.numeroDocumento}
                  </span>
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setCliente(null);
                    setTimeout(() => buscadorCliente.current?.focus(), 0);
                  }}
                >
                  Cambiar
                </Button>
              </div>
            </div>
          ) : (
            <Buscador
              id={`${id}-buscar-cliente`}
              ref={buscadorCliente}
              etiqueta="Cliente"
              placeholder="Nombre, RUC o DNI"
              buscar={buscarClientesParaProforma}
              mostrar={(c) => (
                <>
                  <span className="font-medium">{c.nombre}</span>{' '}
                  <span className="text-muted-foreground">
                    {ETIQUETAS_TIPOS_DOCUMENTO[c.tipoDocumento]} {c.numeroDocumento}
                  </span>
                </>
              )}
              elegir={(c) => {
                setCliente(c);
                setError(null);
                setTimeout(() => campoMensaje.current?.focus(), 0);
              }}
            />
          )}
          <div className="grid content-start gap-2 md:row-span-2">
            <Label htmlFor={`${id}-mensaje`}>Qué pidió</Label>
            <Textarea
              id={`${id}-mensaje`}
              ref={campoMensaje}
              rows={3}
              maxLength={LARGO_MENSAJE_SOLICITUD}
              placeholder="Pega o resume el mensaje del cliente"
              value={mensaje}
              onChange={(evento) => {
                setMensaje(evento.target.value);
              }}
            />
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-accion`}>Próxima acción</Label>
              <Input
                id={`${id}-accion`}
                placeholder="Cotizar"
                maxLength={LARGO_PROXIMA_ACCION}
                value={proximaAccion}
                onChange={(evento) => {
                  setProximaAccion(evento.target.value);
                }}
              />
            </div>
            <FechaRapida
              id={`${id}-fecha`}
              valor={proximaFecha}
              cambiar={setProximaFecha}
              vacioEsHoy
            />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {vendedores.length > 0 && (
            <div className="grid w-full gap-2 sm:w-56">
              <Label htmlFor={`${id}-vendedor`}>Vendedor</Label>
              <Select value={vendedorId} onValueChange={setVendedorId}>
                <SelectTrigger id={`${id}-vendedor`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {vendedores.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="submit" disabled={ocupado} className="w-full sm:w-auto">
            <Plus />
            {ocupado ? 'Guardando…' : 'Registrar solicitud'}
          </Button>
          <span className="hidden text-sm text-muted-foreground sm:inline">
            Ctrl+Enter para registrar
          </span>
        </div>
      </form>
    </Seccion>
  );
}
