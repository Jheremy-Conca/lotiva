'use server';

import {
  PERMISOS,
  LOGO_TAMANO_MAXIMO,
  cambioActivoSchema,
  cambioEmpresaSchema,
  cambioPermisosSchema,
  cambioRolSchema,
  invitacionSchema,
  respuestaInvitacionSchema,
} from '@lotiva/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError, type RespuestaApi } from '../lib/api';
import { campoTexto } from '../lib/formulario';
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
  // El menú y la barra superior muestran la empresa: se recargan todas las pantallas.
  revalidatePath('/', 'layout');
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
  revalidatePath('/usuarios');
  return {
    tipo: 'exito',
    mensaje: cuentaNueva
      ? `Invitación enviada a ${validacion.data.correo}. El enlace vence en 24 horas.`
      : `${validacion.data.correo} ya tenía cuenta: se agregó a esta empresa.`,
  };
}

/** Convierte la respuesta de la API en un aviso para la pantalla. */
function resultado(respuesta: RespuestaApi, exito: string, ruta: string): EstadoAccion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  revalidatePath(ruta);
  return { tipo: 'exito', mensaje: exito };
}

export async function cambiarRolMiembro(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  const { rolCodigo } = cambioRolSchema.parse({ rolCodigo: campoTexto(datos, 'rolCodigo') });
  const usuarioId = encodeURIComponent(campoTexto(datos, 'usuarioId'));
  const respuesta = await llamarApi(`/usuarios/${usuarioId}/rol`, {
    metodo: 'PUT',
    cuerpo: { rolCodigo },
  });
  return resultado(respuesta, 'Rol actualizado', '/usuarios');
}

export async function cambiarActivoMiembro(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  const { activa } = cambioActivoSchema.parse({ activa: campoTexto(datos, 'activa') === 'si' });
  const usuarioId = encodeURIComponent(campoTexto(datos, 'usuarioId'));
  const respuesta = await llamarApi(`/usuarios/${usuarioId}/activo`, {
    metodo: 'PUT',
    cuerpo: { activa },
  });
  return resultado(respuesta, activa ? 'Usuario reactivado' : 'Usuario desactivado', '/usuarios');
}

export async function guardarPermisos(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  const marcados = datos.getAll('permisos').filter((valor) => typeof valor === 'string');
  const { permisos } = cambioPermisosSchema.parse({
    permisos: marcados.filter((valor) => (PERMISOS as readonly string[]).includes(valor)),
  });
  const rolId = encodeURIComponent(campoTexto(datos, 'rolId'));
  const respuesta = await llamarApi(`/roles/${rolId}/permisos`, {
    metodo: 'PUT',
    cuerpo: { permisos },
  });
  return resultado(respuesta, 'Permisos guardados', '/roles');
}

export async function guardarEmpresa(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  // Se valida aquí para avisar rápido; la API vuelve a validar todo.
  const validacion = cambioEmpresaSchema.safeParse({
    razonSocial: campoTexto(datos, 'razonSocial'),
    nombreComercial: campoTexto(datos, 'nombreComercial'),
    direccion: campoTexto(datos, 'direccion'),
  });
  if (!validacion.success) {
    return { tipo: 'error', mensaje: validacion.error.issues.map((p) => p.message).join('. ') };
  }
  const respuesta = await llamarApi('/empresa', { metodo: 'PUT', cuerpo: validacion.data });
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Datos guardados', '/empresa');
}

export async function subirLogo(_previo: EstadoAccion, datos: FormData): Promise<EstadoAccion> {
  const archivo = datos.get('logo');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { tipo: 'error', mensaje: 'Elige un archivo para el logo' };
  }
  if (archivo.size > LOGO_TAMANO_MAXIMO) {
    return { tipo: 'error', mensaje: 'El logo debe pesar como máximo 1 MB' };
  }
  const formulario = new FormData();
  formulario.append('logo', archivo, archivo.name);
  const respuesta = await llamarApi('/empresa/logo', { metodo: 'PUT', formulario });
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Logo guardado', '/empresa');
}

export async function quitarLogo(): Promise<EstadoAccion> {
  const respuesta = await llamarApi('/empresa/logo', { metodo: 'DELETE' });
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Logo quitado', '/empresa');
}
