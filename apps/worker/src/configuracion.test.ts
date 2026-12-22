import { describe, expect, it } from 'vitest';
import { leerConfiguracion } from './configuracion.js';

describe('leerConfiguracion', () => {
  it('acepta una conexión de PostgreSQL', () => {
    const url = 'postgresql://usuario:clave@localhost:5432/base';
    expect(leerConfiguracion({ DATABASE_URL: url })).toEqual({ DATABASE_URL: url });
  });

  it('falla si falta DATABASE_URL', () => {
    expect(() => leerConfiguracion({})).toThrow('Falta DATABASE_URL');
  });

  it('falla si DATABASE_URL no es de PostgreSQL', () => {
    expect(() => leerConfiguracion({ DATABASE_URL: 'mysql://localhost/base' })).toThrow(
      'PostgreSQL',
    );
  });
});
