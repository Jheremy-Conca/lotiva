'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  MAXIMO_CONTACTOS,
  TIPOS_DOCUMENTO,
  datosClienteSchema,
  type Cliente,
} from '@lotiva/shared';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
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
import { crearCliente, editarCliente, type EstadoCliente } from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';

type Entrada = z.input<typeof datosClienteSchema>;
type Salida = z.output<typeof datosClienteSchema>;
type Persona = { id: string; nombre: string };

type CampoContacto = 'nombre' | 'telefono' | 'correo';

/** Nombre del campo de un contacto en el formulario, por ejemplo "contactos.0.nombre". */
function campoContacto<C extends CampoContacto>(i: number, campo: C) {
  return `contactos.${String(i)}.${campo}` as `contactos.${number}.${C}`;
}

// La lista de opciones no admite un valor vacío.
const SIN_VENDEDOR = 'sin-vendedor';

function valoresIniciales(cliente: Cliente | undefined): Entrada {
  return {
    tipoDocumento: cliente?.tipoDocumento ?? 'ruc',
    numeroDocumento: cliente?.numeroDocumento ?? '',
    nombre: cliente?.nombre ?? '',
    direccion: cliente?.direccion ?? '',
    vendedorId: cliente?.vendedor?.id ?? '',
    notas: cliente?.notas ?? '',
    contactos: (cliente?.contactos ?? []).map((contacto) => ({
      nombre: contacto.nombre,
      telefono: contacto.telefono ?? '',
      correo: contacto.correo ?? '',
    })),
  };
}

/** Crear o editar un cliente. Valida aquí; la API valida otra vez y revisa duplicados. */
export function FormularioCliente({
  cliente,
  vendedores,
}: {
  cliente?: Cliente;
  vendedores: Persona[];
}) {
  const router = useRouter();
  const [error, setError] = useState<EstadoCliente | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(datosClienteSchema),
    defaultValues: valoresIniciales(cliente),
  });
  const contactos = useFieldArray({ control: formulario.control, name: 'contactos' });
  const { errors, isSubmitting, isDirty } = formulario.formState;
  const tipo = useWatch({ control: formulario.control, name: 'tipoDocumento' });

  // Un vendedor asignado que ya no está activo se sigue mostrando.
  const opcionesVendedor =
    cliente?.vendedor && !vendedores.some((v) => v.id === cliente.vendedor?.id)
      ? [...vendedores, cliente.vendedor]
      : vendedores;

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = cliente ? await editarCliente(cliente.id, datos) : await crearCliente(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta);
      return;
    }
    toast.success(respuesta.mensaje);
    if (cliente) formulario.reset(formulario.getValues());
    else if (respuesta.clienteId) router.push(`/clientes/${respuesta.clienteId}`);
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate className="grid gap-6">
      <Seccion titulo="Datos del cliente">
        {error && (
          <Aviso tipo="error">
            {error.mensaje}
            {error.duplicadoId && (
              <>
                {' '}
                <Link className="font-medium underline" href={`/clientes/${error.duplicadoId}`}>
                  Abrir el cliente que ya existe
                </Link>
              </>
            )}
          </Aviso>
        )}
        <div className="grid items-start gap-x-4 sm:grid-cols-[10rem_1fr]">
          <div className="mb-4 grid gap-2">
            <Label htmlFor="cliente-tipo-documento">Documento</Label>
            <Controller
              control={formulario.control}
              name="tipoDocumento"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="cliente-tipo-documento" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_DOCUMENTO.map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {ETIQUETAS_TIPOS_DOCUMENTO[valor]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <Campo
            etiqueta={`Número de ${ETIQUETAS_TIPOS_DOCUMENTO[tipo]}`}
            inputMode="numeric"
            autoComplete="off"
            maxLength={tipo === 'ruc' ? 11 : 8}
            error={errors.numeroDocumento?.message}
            {...formulario.register('numeroDocumento')}
          />
        </div>
        <Campo
          etiqueta={tipo === 'ruc' ? 'Razón social' : 'Nombre completo'}
          autoComplete="off"
          error={errors.nombre?.message}
          {...formulario.register('nombre')}
        />
        <Campo
          etiqueta="Dirección (opcional)"
          autoComplete="off"
          error={errors.direccion?.message}
          {...formulario.register('direccion')}
        />
        <div className="mb-4 grid gap-2">
          <Label htmlFor="cliente-vendedor">Vendedor asignado</Label>
          <Controller
            control={formulario.control}
            name="vendedorId"
            render={({ field }) => (
              <Select
                value={field.value || SIN_VENDEDOR}
                onValueChange={(valor) => {
                  field.onChange(valor === SIN_VENDEDOR ? '' : valor);
                }}
              >
                <SelectTrigger id="cliente-vendedor" className="w-full sm:w-80">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SIN_VENDEDOR}>Sin asignar</SelectItem>
                  {opcionesVendedor.map((persona) => (
                    <SelectItem key={persona.id} value={persona.id}>
                      {persona.nombre}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="cliente-notas">Notas (opcional)</Label>
          <Textarea
            id="cliente-notas"
            rows={3}
            aria-invalid={errors.notas ? true : undefined}
            aria-describedby={errors.notas ? 'cliente-notas-error' : undefined}
            {...formulario.register('notas')}
          />
          {errors.notas && (
            <p id="cliente-notas-error" className="text-sm text-destructive">
              {errors.notas.message}
            </p>
          )}
        </div>
      </Seccion>

      <Seccion titulo="Contactos" descripcion="Personas con quienes se coordina. Son opcionales.">
        {contactos.fields.length === 0 && (
          <p className="mb-4 text-sm text-muted-foreground">Todavía no hay contactos.</p>
        )}
        <ul className="grid gap-4">
          {contactos.fields.map((campo, i) => {
            const errorContacto = errors.contactos?.[i];
            return (
              <li
                key={campo.id}
                aria-label={`Contacto ${String(i + 1)}`}
                className="grid items-start gap-x-3 rounded-lg border p-3 pb-0 sm:grid-cols-[1fr_1fr_1fr_auto]"
              >
                <Campo
                  etiqueta="Nombre"
                  autoComplete="off"
                  error={errorContacto?.nombre?.message}
                  {...formulario.register(campoContacto(i, 'nombre'))}
                />
                <Campo
                  etiqueta="Teléfono o WhatsApp"
                  type="tel"
                  autoComplete="off"
                  error={errorContacto?.telefono?.message}
                  {...formulario.register(campoContacto(i, 'telefono'))}
                />
                <Campo
                  etiqueta="Correo"
                  type="email"
                  autoComplete="off"
                  error={errorContacto?.correo?.message}
                  {...formulario.register(campoContacto(i, 'correo'))}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mb-4 sm:mt-[1.375rem]"
                  aria-label={`Quitar contacto ${String(i + 1)}`}
                  onClick={() => {
                    contactos.remove(i);
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
        {errors.contactos?.message && (
          <p className="mt-2 text-sm text-destructive">{errors.contactos.message}</p>
        )}
        {contactos.fields.length < MAXIMO_CONTACTOS && (
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => {
              contactos.append({ nombre: '', telefono: '', correo: '' });
            }}
          >
            <Plus />
            Agregar contacto
          </Button>
        )}
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting || (cliente !== undefined && !isDirty)}>
          {isSubmitting ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Registrar cliente'}
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href="/clientes">{cliente ? 'Volver a clientes' : 'Cancelar'}</Link>
        </Button>
      </div>
    </form>
  );
}
