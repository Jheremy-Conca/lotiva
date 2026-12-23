'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { inicioSesionSchema } from '@lotiva/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { supabaseNavegador } from '@/lib/supabase/navegador';
import { Aviso, Campo } from '../componentes/ui';

type Datos = z.input<typeof inicioSesionSchema>;

export function FormularioInicioSesion({ aviso }: { aviso: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Datos, unknown, z.output<typeof inicioSesionSchema>>({
    resolver: zodResolver(inicioSesionSchema),
    defaultValues: { correo: '', contrasena: '' },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = formulario.formState;

  const enviar = formulario.handleSubmit(async ({ correo, contrasena }) => {
    setError(null);
    const { error: fallo } = await supabaseNavegador().auth.signInWithPassword({
      email: correo,
      password: contrasena,
    });
    if (fallo) {
      setError(
        fallo.code === 'invalid_credentials'
          ? 'Correo o contraseña incorrectos'
          : 'No se pudo iniciar sesión. Vuelve a intentarlo',
      );
      // Así el botón vuelve a estar disponible.
      throw fallo;
    }
    router.replace('/');
    router.refresh();
  });

  // Mientras se abre el inicio, el botón sigue diciendo "Entrando…".
  const entrando = isSubmitting || (isSubmitSuccessful && !error);

  return (
    <form
      onSubmit={(evento) => {
        enviar(evento).catch(() => undefined);
      }}
      noValidate
    >
      {aviso && <Aviso tipo="error">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Campo
        etiqueta="Correo"
        type="email"
        autoComplete="email"
        autoFocus
        error={errors.correo?.message}
        {...formulario.register('correo')}
      />
      <Campo
        etiqueta="Contraseña"
        type="password"
        autoComplete="current-password"
        error={errors.contrasena?.message}
        {...formulario.register('contrasena')}
      />
      <Button type="submit" disabled={entrando} className="mt-2 w-full">
        {entrando ? 'Entrando…' : 'Iniciar sesión'}
      </Button>
      <p className="mt-4 text-center text-sm">
        <Link href="/recuperar-contrasena" className="text-muted-foreground underline">
          Olvidé mi contraseña
        </Link>
      </p>
    </form>
  );
}
