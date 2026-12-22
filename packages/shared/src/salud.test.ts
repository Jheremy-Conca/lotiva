import { describe, expect, it } from 'vitest';
import { respuestaSaludSchema } from './salud.js';

describe('respuestaSaludSchema', () => {
  it('acepta una respuesta válida', () => {
    expect(respuestaSaludSchema.parse({ estado: 'ok', sistema: 'Lotiva' })).toEqual({
      estado: 'ok',
      sistema: 'Lotiva',
    });
  });

  it('rechaza un estado distinto de "ok"', () => {
    expect(respuestaSaludSchema.safeParse({ estado: 'caido', sistema: 'Lotiva' }).success).toBe(
      false,
    );
  });
});
