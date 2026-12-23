'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { campoTexto } from '../../lib/formulario';
import { supabaseNavegador } from '../../lib/supabase/navegador';
import { Aviso, Boton, Campo } from '../componentes/ui';

export function FormularioInicioSesion({ aviso }: { aviso: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setEnviando(true);
    setError(null);
    const { error: fallo } = await supabaseNavegador().auth.signInWithPassword({
      email: campoTexto(datos, 'correo').trim().toLowerCase(),
      password: campoTexto(datos, 'contrasena'),
    });
    if (fallo) {
      setError(
        fallo.code === 'invalid_credentials'
          ? 'Correo o contraseña incorrectos'
          : 'No se pudo iniciar sesión. Vuelve a intentarlo',
      );
      setEnviando(false);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={(evento) => void enviar(evento)}>
      {aviso && <Aviso tipo="error">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      <Campo etiqueta="Correo" name="correo" type="email" autoComplete="email" required autoFocus />
      <Campo
        etiqueta="Contraseña"
        name="contrasena"
        type="password"
        autoComplete="current-password"
        required
      />
      <Boton type="submit" disabled={enviando} className="mt-2 w-full">
        {enviando ? 'Entrando…' : 'Iniciar sesión'}
      </Boton>
      <p className="mt-4 text-center text-sm">
        <Link href="/recuperar-contrasena" className="text-muted-foreground underline">
          Olvidé mi contraseña
        </Link>
      </p>
    </form>
  );
}
