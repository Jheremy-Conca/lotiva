import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServidor } from '../../../lib/supabase/servidor';

const TIPOS = ['invite', 'recovery'] as const;
type Tipo = (typeof TIPOS)[number];

/**
 * Destino de los enlaces de los correos (invitación y recuperación).
 * Valida el enlace con Supabase, abre la sesión y lleva a crear la contraseña.
 */
export async function GET(peticion: NextRequest) {
  const parametros = peticion.nextUrl.searchParams;
  const tokenHash = parametros.get('token_hash');
  const tipo = parametros.get('type');
  const destino = peticion.nextUrl.clone();
  destino.search = '';

  if (tokenHash && TIPOS.includes(tipo as Tipo)) {
    const supabase = await supabaseServidor();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo as Tipo });
    if (!error) {
      destino.pathname = '/crear-contrasena';
      if (tipo === 'invite') destino.searchParams.set('bienvenida', '1');
      return NextResponse.redirect(destino);
    }
  }
  destino.pathname = '/iniciar-sesion';
  destino.searchParams.set('aviso', 'enlace');
  return NextResponse.redirect(destino);
}
