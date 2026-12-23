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
interface OpcionesLlamada {
  metodo?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  cuerpo?: unknown;
  /** Para subir archivos (multipart/form-data). */
  formulario?: FormData;
}

async function pedirApi(ruta: string, opciones: OpcionesLlamada): Promise<Response | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;

  const metodo = opciones.metodo ?? 'GET';
  const pedir = () =>
    fetch(`${configuracionWeb().apiUrl}${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token}`,
        ...(opciones.cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(opciones.cuerpo === undefined ? {} : { body: JSON.stringify(opciones.cuerpo) }),
      ...(opciones.formulario ? { body: opciones.formulario } : {}),
      cache: 'no-store',
    });

  try {
    return await pedir();
  } catch (error) {
    // Una consulta (GET) no cambia datos: si falló la conexión, se reintenta una vez.
    // Los cambios no se reintentan, para no hacerlos dos veces.
    if (metodo !== 'GET' || !esErrorDeConexion(error)) throw error;
    await new Promise((listo) => setTimeout(listo, 300));
    return pedir();
  }
}

const CODIGOS_CONEXION = new Set(['ECONNRESET', 'ECONNREFUSED', 'UND_ERR_SOCKET', 'EPIPE']);

function esErrorDeConexion(error: unknown): boolean {
  const causa = error instanceof Error ? error.cause : undefined;
  return (
    typeof causa === 'object' &&
    causa !== null &&
    'code' in causa &&
    typeof causa.code === 'string' &&
    CODIGOS_CONEXION.has(causa.code)
  );
}

export async function llamarApi(
  ruta: string,
  opciones: OpcionesLlamada = {},
): Promise<RespuestaApi> {
  const respuesta = await pedirApi(ruta, opciones);
  if (!respuesta) return { estado: 401, cuerpo: null };
  const texto = await respuesta.text();
  return { estado: respuesta.status, cuerpo: texto ? (JSON.parse(texto) as unknown) : null };
}

/** Igual que llamarApi, pero devuelve la respuesta tal cual (por ejemplo, una imagen). */
export async function llamarApiArchivo(ruta: string): Promise<Response | null> {
  return pedirApi(ruta, {});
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
