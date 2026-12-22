import { describe, expect, it } from 'vitest';
import { cambioEmpresaSchema } from './empresa.js';

const mensajes = (valor: unknown) =>
  cambioEmpresaSchema.safeParse(valor).error?.issues.map((i) => i.message);

describe('cambio de datos de la empresa', () => {
  it('limpia espacios y deja vacíos los campos opcionales sin texto', () => {
    expect(
      cambioEmpresaSchema.parse({
        razonSocial: '  Empresa Demo S.A.C. ',
        nombreComercial: ' ',
        direccion: 'Av. Siempre Viva 123',
      }),
    ).toEqual({
      razonSocial: 'Empresa Demo S.A.C.',
      nombreComercial: null,
      direccion: 'Av. Siempre Viva 123',
    });
  });

  it('ejemplo 7: rechaza una razón social vacía', () => {
    expect(mensajes({ razonSocial: '   ', nombreComercial: null, direccion: null })).toEqual([
      'Escribe la razón social',
    ]);
  });

  it('ejemplo 3: rechaza un cambio de RUC', () => {
    expect(
      mensajes({ razonSocial: 'Demo', nombreComercial: null, direccion: null, ruc: '20999999999' }),
    ).toEqual(['El RUC no se puede cambiar']);
  });

  it('rechaza textos demasiado largos', () => {
    expect(
      mensajes({ razonSocial: 'x'.repeat(201), nombreComercial: null, direccion: 'y'.repeat(301) }),
    ).toEqual(['La razón social es demasiado larga', 'La dirección es demasiado larga']);
  });
});
