import { describe, expect, it } from 'vitest';
import { leerConfiguracion } from './configuracion.js';

const url = 'postgresql://lotiva_api:clave@localhost:5432/base';

describe('leerConfiguracion (API)', () => {
  it('usa el puerto 3001 si no se indica otro', () => {
    expect(leerConfiguracion({ DATABASE_URL_API: url })).toEqual({
      API_PUERTO: 3001,
      DATABASE_URL_API: url,
    });
  });

  it('falla si falta DATABASE_URL_API', () => {
    expect(() => leerConfiguracion({})).toThrow('Falta DATABASE_URL_API');
  });
});
