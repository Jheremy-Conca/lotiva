import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { configuracionWeb } from '../configuracion';

/** Supabase en el servidor de Next.js, con la sesión guardada en cookies. */
export async function supabaseServidor() {
  const almacen = await cookies();
  const { supabaseUrl, supabaseClave } = configuracionWeb();
  return createServerClient(supabaseUrl, supabaseClave, {
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (lista) => {
        try {
          for (const { name, value, options } of lista) almacen.set(name, value, options);
        } catch {
          // Desde una página no se pueden escribir cookies; el proxy ya renueva la sesión.
        }
      },
    },
  });
}
