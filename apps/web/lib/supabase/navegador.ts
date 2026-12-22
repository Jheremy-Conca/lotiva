import { createBrowserClient } from '@supabase/ssr';
import { configuracionWeb } from '../configuracion';

/** Supabase en el navegador: solo para iniciar sesión. Los datos van por la API. */
export function supabaseNavegador() {
  const { supabaseUrl, supabaseClave } = configuracionWeb();
  return createBrowserClient(supabaseUrl, supabaseClave);
}
