import { configuracionWeb } from './configuracion';
import { supabaseServidor } from './supabase/servidor';

export interface RespuestaApi {
  estado: number;
  cuerpo: unknown;
}

/**
 * Llama a la API desde el servidor de Next.js con el token de la sesión.
 * La API valida el token, la empresa y los permisos en cada llamada.
 */
export async function llamarApi(
  ruta: string,
  opciones: { metodo?: 'GET' | 'POST' | 'PUT'; cuerpo?: unknown } = {},
): Promise<RespuestaApi> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { estado: 401, cuerpo: null };

  const respuesta = await fetch(`${configuracionWeb().apiUrl}${ruta}`, {
    method: opciones.metodo ?? 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      ...(opciones.cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(opciones.cuerpo === undefined ? {} : { body: JSON.stringify(opciones.cuerpo) }),
    cache: 'no-store',
  });
  const texto = await respuesta.text();
  return { estado: respuesta.status, cuerpo: texto ? (JSON.parse(texto) as unknown) : null };
}

/** Mensaje de error de la API para mostrar a la persona. */
export function mensajeDeError(cuerpo: unknown): string {
  if (cuerpo && typeof cuerpo === 'object' && 'message' in cuerpo) {
    const { message } = cuerpo;
    if (Array.isArray(message)) return message.join('. ');
    if (typeof message === 'string') return message;
  }
  return 'Algo salió mal. Vuelve a intentarlo';
}
