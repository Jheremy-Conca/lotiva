'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ROLES_BASE, invitacionSchema, type Miembro } from '@lotiva/shared';
import { useState, useTransition } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import {
  AlertDialog,
  AlertDialogAction,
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
import {
  cambiarActivoMiembro,
  cambiarRolMiembro,
  invitar,
  type EstadoAccion,
} from '../../acciones';
import { Aviso, Campo } from '../../componentes/ui';

const ROLES = Object.entries(ROLES_BASE).map(([codigo, rol]) => ({ codigo, nombre: rol.nombre }));

function SelectorRol({
  id,
  valor,
  onChange,
  etiqueta,
  disabled,
}: {
  id?: string;
  valor: string;
  onChange: (valor: string) => void;
  etiqueta?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={valor} onValueChange={onChange} disabled={disabled ?? false}>
      <SelectTrigger id={id} aria-label={etiqueta} className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((rol) => (
          <SelectItem key={rol.codigo} value={rol.codigo}>
            {rol.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type DatosInvitacion = z.input<typeof invitacionSchema>;

export function FormularioInvitacion() {
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<DatosInvitacion, unknown, z.output<typeof invitacionSchema>>({
    resolver: zodResolver(invitacionSchema),
    defaultValues: { nombre: '', correo: '', rolCodigo: 'vendedor' },
  });
  const { errors, isSubmitting } = formulario.formState;

  const enviar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = await invitar(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset();
  });

  return (
    <form onSubmit={(evento) => void enviar(evento)} noValidate>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Campo
          etiqueta="Nombre"
          autoComplete="off"
          error={errors.nombre?.message}
          {...formulario.register('nombre')}
        />
        <Campo
          etiqueta="Correo"
          type="email"
          autoComplete="off"
          error={errors.correo?.message}
          {...formulario.register('correo')}
        />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor="invitacion-rol">Rol</Label>
          <Controller
            control={formulario.control}
            name="rolCodigo"
            render={({ field }) => (
              <SelectorRol id="invitacion-rol" valor={field.value} onChange={field.onChange} />
            )}
          />
        </div>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando…' : 'Enviar invitación'}
        </Button>
      </div>
    </form>
  );
}

/** Avisa el resultado: un aviso breve si salió bien, o el error. */
function avisar(respuesta: EstadoAccion) {
  if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
  else toast.error(respuesta.mensaje);
}

/** Cambiar el rol de un miembro. */
export function RolMiembro({ miembro }: { miembro: Miembro }) {
  const [rol, setRol] = useState(miembro.rol.codigo);
  const [guardando, iniciar] = useTransition();
  return (
    <div className="flex items-center gap-2">
      <SelectorRol
        valor={rol}
        onChange={setRol}
        etiqueta={`Rol de ${miembro.nombre}`}
        disabled={guardando}
      />
      {rol !== miembro.rol.codigo && (
        <Button
          size="sm"
          disabled={guardando}
          onClick={() => {
            iniciar(async () => {
              const respuesta = await cambiarRolMiembro(miembro.usuarioId, { rolCodigo: rol });
              avisar(respuesta);
              if (respuesta.tipo === 'error') setRol(miembro.rol.codigo);
            });
          }}
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </Button>
      )}
    </div>
  );
}

/** Desactivar (con confirmación) o reactivar a un miembro. */
export function EstadoMiembro({ miembro }: { miembro: Miembro }) {
  const [guardando, iniciar] = useTransition();
  const cambiar = (activa: boolean) => {
    iniciar(async () => {
      avisar(await cambiarActivoMiembro(miembro.usuarioId, { activa }));
    });
  };

  if (!miembro.activa) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={guardando}
        onClick={() => {
          cambiar(true);
        }}
      >
        {guardando ? 'Reactivando…' : 'Reactivar'}
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={guardando}>
          {guardando ? 'Desactivando…' : 'Desactivar'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Desactivar a {miembro.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            No podrá entrar a esta empresa hasta que alguien lo reactive. Sus datos y su historial
            se conservan.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={() => {
              cambiar(false);
            }}
          >
            Sí, desactivar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
