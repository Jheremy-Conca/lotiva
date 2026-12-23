import { describe, expect, it } from 'vitest';
import { cambioConfiguracionProformasSchema, numeroProforma } from './proformas.js';

const VALIDA = {
  serie: 'pf01',
  siguienteNumero: '6028',
  tasaIgv: '18',
  diasVigencia: '0',
  condicionesPago: ['Contado', ' Crédito 30 días '],
};

describe('número de proforma', () => {
  it('serie y 8 dígitos', () => {
    expect(numeroProforma('PF01', 27)).toBe('PF01-00000027');
    expect(numeroProforma('PF01', 12345678)).toBe('PF01-12345678');
  });
});

describe('configuración de proformas', () => {
  it('acepta y limpia los datos', () => {
    expect(cambioConfiguracionProformasSchema.parse(VALIDA)).toEqual({
      serie: 'PF01',
      siguienteNumero: 6028,
      tasaIgv: '18',
      diasVigencia: 0,
      condicionesPago: ['Contado', 'Crédito 30 días'],
    });
  });

  it('la serie tiene 4 letras o números', () => {
    for (const serie of ['PF1', 'PF-1', 'PF012', '']) {
      expect(cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, serie }).success).toBe(
        false,
      );
    }
  });

  it('el siguiente número va de 1 a 99999999 y es entero', () => {
    for (const siguienteNumero of ['0', '100000000', '2.5', 'abc']) {
      expect(
        cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, siguienteNumero }).success,
      ).toBe(false);
    }
  });

  it('la vigencia va de 0 a 365 días', () => {
    expect(
      cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, diasVigencia: '366' }).success,
    ).toBe(false);
    expect(
      cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, diasVigencia: '-1' }).success,
    ).toBe(false);
  });

  it('no acepta condiciones de pago vacías ni repetidas', () => {
    expect(
      cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, condicionesPago: ['  '] }).success,
    ).toBe(false);
    expect(
      cambioConfiguracionProformasSchema.safeParse({
        ...VALIDA,
        condicionesPago: ['Contado', 'contado'],
      }).success,
    ).toBe(false);
  });
});
