'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR,
  TIPOS_DOCUMENTO_PROVEEDOR,
  datosProveedorSchema,
  type Proveedor,
} from '@lotiva/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
import { crearProveedor, editarProveedor, type EstadoProveedor } from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';

type Entrada = z.input<typeof datosProveedorSchema>;
type Salida = z.output<typeof datosProveedorSchema>;

function valoresIniciales(proveedor: Proveedor | undefined): Entrada {
  return {
    tipoDocumento: proveedor?.tipoDocumento ?? 'ruc',
    numeroDocumento: proveedor?.numeroDocumento ?? '',
    nombre: proveedor?.nombre ?? '',
    direccion: proveedor?.direccion ?? '',
    contacto: proveedor?.contacto ?? '',
    telefono: proveedor?.telefono ?? '',
    correo: proveedor?.correo ?? '',
    notas: proveedor?.notas ?? '',
  };
}

/** Crear o editar un proveedor. Valida aquí; la API valida otra vez y revisa duplicados. */
export function FormularioProveedor({ proveedor }: { proveedor?: Proveedor }) {
  const router = useRouter();
  const [error, setError] = useState<EstadoProveedor | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(datosProveedorSchema),
    defaultValues: valoresIniciales(proveedor),
  });
  const { errors, isSubmitting, isDirty } = formulario.formState;
  const tipo = useWatch({ control: formulario.control, name: 'tipoDocumento' });

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = proveedor
      ? await editarProveedor(proveedor.id, datos)
      : await crearProveedor(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta);
      return;
    }
    toast.success(respuesta.mensaje);
    if (proveedor) formulario.reset(formulario.getValues());
    else if (respuesta.proveedorId) router.push(`/proveedores/${respuesta.proveedorId}`);
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate className="grid gap-6">
      <Seccion titulo="Datos del proveedor">
        {error && (
          <Aviso tipo="error">
            {error.mensaje}
            {error.duplicadoId && (
              <>
                {' '}
                <Link className="font-medium underline" href={`/proveedores/${error.duplicadoId}`}>
                  Abrir el proveedor que ya existe
                </Link>
              </>
            )}
          </Aviso>
        )}
        <div className="grid items-start gap-x-4 sm:grid-cols-[10rem_1fr]">
          <div className="mb-4 grid gap-2">
            <Label htmlFor="proveedor-tipo-documento">Documento</Label>
            <Controller
              control={formulario.control}
              name="tipoDocumento"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="proveedor-tipo-documento" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIPOS_DOCUMENTO_PROVEEDOR.map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[valor]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <Campo
            etiqueta={tipo === 'ruc' ? 'Número de RUC' : 'Identificación del proveedor'}
            inputMode={tipo === 'ruc' ? 'numeric' : 'text'}
            autoComplete="off"
            maxLength={tipo === 'ruc' ? 11 : 20}
            error={errors.numeroDocumento?.message}
            {...formulario.register('numeroDocumento')}
          />
        </div>
        <Campo
          etiqueta="Razón social"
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
        <div className="grid items-start gap-x-3 sm:grid-cols-3">
          <Campo
            etiqueta="Contacto (opcional)"
            autoComplete="off"
            error={errors.contacto?.message}
            {...formulario.register('contacto')}
          />
          <Campo
            etiqueta="Teléfono (opcional)"
            type="tel"
            autoComplete="off"
            error={errors.telefono?.message}
            {...formulario.register('telefono')}
          />
          <Campo
            etiqueta="Correo (opcional)"
            type="email"
            autoComplete="off"
            error={errors.correo?.message}
            {...formulario.register('correo')}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="proveedor-notas">Notas (opcional)</Label>
          <Textarea
            id="proveedor-notas"
            rows={3}
            aria-invalid={errors.notas ? true : undefined}
            aria-describedby={errors.notas ? 'proveedor-notas-error' : undefined}
            {...formulario.register('notas')}
          />
          {errors.notas && (
            <p id="proveedor-notas-error" className="text-sm text-destructive">
              {errors.notas.message}
            </p>
          )}
        </div>
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting || (proveedor !== undefined && !isDirty)}>
          {isSubmitting ? 'Guardando…' : proveedor ? 'Guardar cambios' : 'Registrar proveedor'}
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href="/proveedores">{proveedor ? 'Volver a proveedores' : 'Cancelar'}</Link>
        </Button>
      </div>
    </form>
  );
}
