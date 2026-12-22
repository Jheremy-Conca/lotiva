import { llamarApiArchivo } from '../../../lib/api';

/**
 * Logo de la empresa activa. El navegador no habla con Storage: la web lo pide
 * a la API con la sesión, y la API comprueba de qué empresa es.
 */
export async function GET(): Promise<Response> {
  const respuesta = await llamarApiArchivo('/empresa/logo');
  if (!respuesta?.ok) return new Response(null, { status: respuesta?.status ?? 401 });
  return new Response(respuesta.body, {
    headers: {
      'content-type': respuesta.headers.get('content-type') ?? 'application/octet-stream',
      // La URL lleva el id del logo: si cambia el logo, cambia la URL.
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
    },
  });
}
