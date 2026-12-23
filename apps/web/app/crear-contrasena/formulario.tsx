'use client';

import { LARGO_MINIMO_CONTRASENA, contrasenaSchema } from '@lotiva/shared';
import { useRouter } from 'next/navigation';
import { useState, type SubmitEvent } from 'react';
import { campoTexto } from '../../lib/formulario';
import { supabaseNavegador } from '../../lib/supabase/navegador';
import { Aviso, Boton, Campo } from '../componentes/ui';

export function FormularioContrasena() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const contrasena = campoTexto(datos, 'contrasena');
    const validacion = contrasenaSchema.safeParse(contrasena);
    if (!validacion.success) {
      setError(validacion.error.issues[0]?.message ?? 'Contraseña no válida');
      return;
    }
    if (contrasena !== campoTexto(datos, 'repetir')) {
      setError('Las contraseñas no coinciden');
      return;
    }
    setEnviando(true);
    setError(null);
    const { error: fallo } = await supabaseNavegador().auth.updateUser({ password: contrasena });
    if (fallo) {
      setError(
        fallo.code === 'same_password'
          ? 'Usa una contraseña distinta a la anterior'
          : 'No se pudo guardar la contraseña. Vuelve a intentarlo',
      );
      setEnviando(false);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <form onSubmit={(evento) => void enviar(evento)}>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <p className="mb-3 text-sm text-muted-foreground">
        Mínimo {LARGO_MINIMO_CONTRASENA} caracteres, con al menos una letra y un número.
      </p>
      <Campo
        etiqueta="Contraseña nueva"
        name="contrasena"
        type="password"
        autoComplete="new-password"
        required
        autoFocus
      />
      <Campo
        etiqueta="Repetir contraseña"
        name="repetir"
        type="password"
        autoComplete="new-password"
        required
      />
      <Boton type="submit" disabled={enviando} className="mt-2 w-full">
        {enviando ? 'Guardando…' : 'Guardar contraseña'}
      </Boton>
    </form>
  );
}
