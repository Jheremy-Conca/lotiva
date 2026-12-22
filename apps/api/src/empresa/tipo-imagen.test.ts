import { describe, expect, it } from 'vitest';
import { detectarTipoImagen } from './tipo-imagen.js';

const bytes = (...valores: (number | string)[]) =>
  Uint8Array.from(
    valores.flatMap((v) => (typeof v === 'string' ? Array.from(new TextEncoder().encode(v)) : [v])),
  );

describe('tipo real del logo (por su contenido, no por el nombre)', () => {
  it('reconoce PNG, JPG y WebP', () => {
    expect(detectarTipoImagen(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0))).toEqual({
      tipo: 'image/png',
      extension: 'png',
    });
    expect(detectarTipoImagen(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toEqual({
      tipo: 'image/jpeg',
      extension: 'jpg',
    });
    expect(detectarTipoImagen(bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 '))).toEqual({
      tipo: 'image/webp',
      extension: 'webp',
    });
  });

  it('rechaza un PDF, un texto y un archivo vacío', () => {
    expect(detectarTipoImagen(bytes('%PDF-1.7'))).toBeNull();
    expect(detectarTipoImagen(bytes('hola, no soy una imagen'))).toBeNull();
    expect(detectarTipoImagen(new Uint8Array())).toBeNull();
  });
});
