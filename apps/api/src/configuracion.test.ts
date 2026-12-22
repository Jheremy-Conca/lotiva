import { describe, expect, it } from 'vitest';
import { leerConfiguracion } from './configuracion.js';

const completa = {
  DATABASE_URL_API: 'postgresql://lotiva_api:clave@localhost:5432/base',
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_SECRET_KEY: 'clave-secreta-ficticia-para-pruebas',
};

describe('leerConfiguracion (API)', () => {
  it('usa el puerto 3001 si no se indica otro', () => {
    expect(leerConfiguracion(completa)).toEqual({ API_PUERTO: 3001, ...completa });
  });

  it('falla si falta DATABASE_URL_API', () => {
    expect(() => leerConfiguracion({ ...completa, DATABASE_URL_API: undefined })).toThrow(
      'Falta DATABASE_URL_API',
    );
  });

  it('falla si falta la configuración de Supabase', () => {
    expect(() => leerConfiguracion({ DATABASE_URL_API: completa.DATABASE_URL_API })).toThrow(
      /SUPABASE_URL.*SUPABASE_SECRET_KEY/,
    );
  });
});
