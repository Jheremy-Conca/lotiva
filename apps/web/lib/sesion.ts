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

/**
 * Para las páginas internas. El layout ya muestra el error de sesión; la página
 * (que se arma al mismo tiempo) solo devuelve null en ese caso.
 */
export async function sesionDePagina(): Promise<RespuestaSesion | null> {
  const resultado = await obtenerSesion();
  return resultado.tipo === 'ok' ? resultado.sesion : null;
}
