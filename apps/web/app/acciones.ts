'use server';

import { invitacionSchema, respuestaInvitacionSchema } from '@lotiva/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../lib/api';
import { supabaseServidor } from '../lib/supabase/servidor';

export async function cerrarSesion(): Promise<void> {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  redirect('/iniciar-sesion');
}

export interface EstadoAccion {
  tipo: 'inicial' | 'error' | 'exito';
  mensaje: string;
}

export async function cambiarEmpresa(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  const { estado, cuerpo } = await llamarApi('/sesion/empresa-activa', {
    metodo: 'PUT',
    cuerpo: { empresaId: datos.get('empresaId') },
  });
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(cuerpo) };
  revalidatePath('/');
  return { tipo: 'exito', mensaje: '' };
}

export async function invitar(_previo: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  // Se valida aquí para avisar rápido; la API vuelve a validar todo.
  const validacion = invitacionSchema.safeParse({
    correo: datos.get('correo'),
    nombre: datos.get('nombre'),
    rolCodigo: datos.get('rolCodigo'),
  });
  if (!validacion.success) {
    return { tipo: 'error', mensaje: validacion.error.issues.map((p) => p.message).join('. ') };
  }
  const { estado, cuerpo } = await llamarApi('/invitaciones', {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(cuerpo) };
  const { cuentaNueva } = respuestaInvitacionSchema.parse(cuerpo);
  return {
    tipo: 'exito',
    mensaje: cuentaNueva
      ? `Invitación enviada a ${validacion.data.correo}. El enlace vence en 24 horas.`
      : `${validacion.data.correo} ya tenía cuenta: se agregó a esta empresa.`,
  };
}
