import { describe, expect, it } from 'vitest';
import { datosAlmacenSchema } from './almacenes.js';

describe('datosAlmacenSchema', () => {
  it('pide nombre y deja la dirección opcional, sin espacios de sobra', () => {
    expect(datosAlmacenSchema.parse({ nombre: '  Almacén Lurín ', direccion: '' })).toEqual({
      nombre: 'Almacén Lurín',
      direccion: null,
    });
    expect(datosAlmacenSchema.safeParse({ nombre: '  ' }).success).toBe(false);
    expect(datosAlmacenSchema.safeParse({ nombre: 'x'.repeat(81) }).success).toBe(false);
  });
});
