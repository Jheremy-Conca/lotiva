'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LARGO_MINIMO_CONTRASENA, nuevaContrasenaSchema } from '@lotiva/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { supabaseNavegador } from '@/lib/supabase/navegador';
import { Aviso, Campo } from '../componentes/ui';

type Datos = z.input<typeof nuevaContrasenaSchema>;

export function FormularioContrasena() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Datos, unknown, z.output<typeof nuevaContrasenaSchema>>({
    resolver: zodResolver(nuevaContrasenaSchema),
    defaultValues: { contrasena: '', repetir: '' },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = formulario.formState;

  const enviar = formulario.handleSubmit(async ({ contrasena }) => {
    setError(null);
    const { error: fallo } = await supabaseNavegador().auth.updateUser({ password: contrasena });
    if (fallo) {
      setError(
        fallo.code === 'same_password'
          ? 'Usa una contraseña distinta a la anterior'
          : 'No se pudo guardar la contraseña. Vuelve a intentarlo',
      );
      throw fallo;
    }
    router.replace('/');
    router.refresh();
  });

  const guardando = isSubmitting || (isSubmitSuccessful && !error);

  return (
    <form
      onSubmit={(evento) => {
        enviar(evento).catch(() => undefined);
      }}
      noValidate
    >
      {error && <Aviso tipo="error">{error}</Aviso>}
      <p className="mb-4 text-sm text-muted-foreground">
        Mínimo {LARGO_MINIMO_CONTRASENA} caracteres, con al menos una letra y un número.
      </p>
      <Campo
        etiqueta="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        autoFocus
        error={errors.contrasena?.message}
        {...formulario.register('contrasena')}
      />
      <Campo
        etiqueta="Repetir contraseña"
        type="password"
        autoComplete="new-password"
        error={errors.repetir?.message}
        {...formulario.register('repetir')}
      />
      <Button type="submit" disabled={guardando} className="mt-2 w-full">
        {guardando ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}
