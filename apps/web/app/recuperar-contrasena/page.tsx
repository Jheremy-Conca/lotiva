'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { recuperarContrasenaSchema } from '@lotiva/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { supabaseNavegador } from '@/lib/supabase/navegador';
import { Aviso, Campo, PantallaCentrada } from '../componentes/ui';

type Datos = z.input<typeof recuperarContrasenaSchema>;

export default function RecuperarContrasena() {
  const [estado, setEstado] = useState<'inicial' | 'enviado' | 'error'>('inicial');
  const formulario = useForm<Datos, unknown, z.output<typeof recuperarContrasenaSchema>>({
    resolver: zodResolver(recuperarContrasenaSchema),
    defaultValues: { correo: '' },
  });
  const { errors, isSubmitting } = formulario.formState;

  const enviar = formulario.handleSubmit(async ({ correo }) => {
    const { error } = await supabaseNavegador().auth.resetPasswordForEmail(correo);
    // Por seguridad no se dice si el correo existe: el mensaje es el mismo.
    setEstado(error && error.status !== 400 ? 'error' : 'enviado');
  });

  return (
    <PantallaCentrada titulo="Recuperar contraseña">
      {estado === 'enviado' ? (
        <Aviso tipo="exito">
          Si el correo está registrado, te llegará un enlace para crear una contraseña nueva. Vence
          en 24 horas.
        </Aviso>
      ) : (
        <form onSubmit={(evento) => void enviar(evento)} noValidate>
          {estado === 'error' && (
            <Aviso tipo="error">No se pudo enviar el correo. Vuelve a intentarlo.</Aviso>
          )}
          <Campo
            etiqueta="Correo"
            type="email"
            autoComplete="email"
            autoFocus
            error={errors.correo?.message}
            {...formulario.register('correo')}
          />
          <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
            {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
          </Button>
        </form>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/iniciar-sesion" className="text-muted-foreground underline">
          Volver a iniciar sesión
        </Link>
      </p>
    </PantallaCentrada>
  );
}
