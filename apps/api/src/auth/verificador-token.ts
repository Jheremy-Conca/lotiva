import { UnauthorizedException } from '@nestjs/common';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Comprueba el token de sesión que entrega Supabase Auth.
 *
 * Supabase firma los tokens con una clave privada; aquí se verifican con sus
 * claves públicas (JWKS). Un token vencido, alterado o de otro emisor se rechaza.
 */
export class VerificadorToken {
  constructor(
    private readonly claves: JWTVerifyGetKey,
    private readonly emisor: string,
  ) {}

  static desdeSupabase(urlSupabase: string): VerificadorToken {
    const emisor = `${urlSupabase.replace(/\/+$/, '')}/auth/v1`;
    const claves = createRemoteJWKSet(new URL(`${emisor}/.well-known/jwks.json`));
    return new VerificadorToken(claves, emisor);
  }

  /** Devuelve el id del usuario. Falla con 401 si el token no es válido. */
  async verificar(token: string): Promise<string> {
    try {
      const { payload } = await jwtVerify(token, this.claves, {
        issuer: this.emisor,
        audience: 'authenticated',
        algorithms: ['ES256', 'RS256'],
      });
      if (typeof payload.sub !== 'string' || payload['is_anonymous'] === true) {
        throw new UnauthorizedException('Sesión no válida');
      }
      return payload.sub;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      if (error instanceof errors.JWTExpired) {
        throw new UnauthorizedException('La sesión venció. Vuelve a iniciar sesión');
      }
      if (error instanceof errors.JOSEError) throw new UnauthorizedException('Sesión no válida');
      throw error;
    }
  }
}
