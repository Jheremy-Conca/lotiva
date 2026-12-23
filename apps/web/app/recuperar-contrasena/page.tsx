'use client';

import Link from 'next/link';
import { useState, type SubmitEvent } from 'react';
import { campoTexto } from '../../lib/formulario';
import { supabaseNavegador } from '../../lib/supabase/navegador';
import { Aviso, Boton, Campo, PantallaCentrada } from '../componentes/ui';

export default function RecuperarContrasena() {
  const [estado, setEstado] = useState<'inicial' | 'enviando' | 'enviado' | 'error'>('inicial');

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    setEstado('enviando');
    const correo = campoTexto(new FormData(evento.currentTarget), 'correo').trim().toLowerCase();
    const { error } = await supabaseNavegador().auth.resetPasswordForEmail(correo);
    // Por seguridad no se dice si el correo existe: el mensaje es el mismo.
    setEstado(error && error.status !== 400 ? 'error' : 'enviado');
  }

  return (
    <PantallaCentrada titulo="Recuperar contraseña">
      {estado === 'enviado' ? (
        <Aviso tipo="exito">
          Si el correo está registrado, te llegará un enlace para crear una contraseña nueva. Vence
          en 24 horas.
        </Aviso>
      ) : (
        <form onSubmit={(evento) => void enviar(evento)}>
          {estado === 'error' && (
            <Aviso tipo="error">No se pudo enviar el correo. Vuelve a intentarlo.</Aviso>
          )}
          <Campo
            etiqueta="Correo"
            name="correo"
            type="email"
            autoComplete="email"
            required
            autoFocus
          />
          <Boton type="submit" disabled={estado === 'enviando'} className="mt-2 w-full">
            {estado === 'enviando' ? 'Enviando…' : 'Enviar enlace'}
          </Boton>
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
