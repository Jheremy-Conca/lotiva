import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { configuracionWeb } from './lib/configuracion';

const RUTAS_PUBLICAS = ['/iniciar-sesion', '/recuperar-contrasena', '/auth/confirmar'];

/**
 * Antes de cada página: renueva la sesión de Supabase si está por vencer y
 * manda a "Iniciar sesión" a quien no la tiene. Los permisos los valida la API.
 */
export async function proxy(peticion: NextRequest) {
  let respuesta = NextResponse.next({ request: peticion });
  const { supabaseUrl, supabaseClave } = configuracionWeb();
  const supabase = createServerClient(supabaseUrl, supabaseClave, {
    cookies: {
      getAll: () => peticion.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) peticion.cookies.set(name, value);
        respuesta = NextResponse.next({ request: peticion });
        for (const { name, value, options } of lista) respuesta.cookies.set(name, value, options);
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const ruta = peticion.nextUrl.pathname;
  const esPublica = RUTAS_PUBLICAS.some((p) => ruta === p || ruta.startsWith(`${p}/`));
  if (!data?.claims && !esPublica) {
    const destino = peticion.nextUrl.clone();
    destino.pathname = '/iniciar-sesion';
    destino.search = '';
    return NextResponse.redirect(destino);
  }
  return respuesta;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
