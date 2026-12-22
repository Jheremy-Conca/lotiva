import { respuestaSesionSchema, type RespuestaSesion } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { llamarApi, mensajeDeError } from './api';

export type ResultadoSesion =
  { tipo: 'ok'; sesion: RespuestaSesion } | { tipo: 'error'; mensaje: string };

/** Sesión validada por la API. Se pide una sola vez por página. */
export const obtenerSesion = cache(async (): Promise<ResultadoSesion> => {
  const { estado, cuerpo } = await llamarApi('/sesion');
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(cuerpo) };
  return { tipo: 'ok', sesion: respuestaSesionSchema.parse(cuerpo) };
});
