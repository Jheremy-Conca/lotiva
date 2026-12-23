import { describe, expect, it } from 'vitest';
import { montoEnLetras } from './letras.js';

describe('total en letras', () => {
  it('como en la proforma de ejemplo: letras, céntimos sobre 100 y moneda', () => {
    expect(montoEnLetras('2277.40', 'PEN')).toBe(
      'DOS MIL DOSCIENTOS SETENTA Y SIETE CON 40/100 SOLES',
    );
    expect(montoEnLetras('3105.80', 'PEN')).toBe('TRES MIL CIENTO CINCO CON 80/100 SOLES');
    expect(montoEnLetras('743.40', 'USD')).toBe(
      'SETECIENTOS CUARENTA Y TRES CON 40/100 DÓLARES AMERICANOS',
    );
  });

  it('unidades, decenas y centenas', () => {
    const casos: [string, string][] = [
      ['0', 'CERO'],
      ['1', 'UNO'],
      ['15', 'QUINCE'],
      ['16', 'DIECISÉIS'],
      ['20', 'VEINTE'],
      ['21', 'VEINTIUNO'],
      ['22', 'VEINTIDÓS'],
      ['30', 'TREINTA'],
      ['99', 'NOVENTA Y NUEVE'],
      ['100', 'CIEN'],
      ['101', 'CIENTO UNO'],
      ['500', 'QUINIENTOS'],
      ['777', 'SETECIENTOS SETENTA Y SIETE'],
      ['999', 'NOVECIENTOS NOVENTA Y NUEVE'],
    ];
    for (const [monto, letras] of casos) {
      expect(montoEnLetras(monto, 'PEN')).toBe(`${letras} CON 00/100 SOLES`);
    }
  });

  it('miles y millones, con "un" delante de mil y millón', () => {
    const casos: [string, string][] = [
      ['1000', 'MIL'],
      ['1001', 'MIL UNO'],
      ['2000', 'DOS MIL'],
      ['21000', 'VEINTIÚN MIL'],
      ['31500', 'TREINTA Y UN MIL QUINIENTOS'],
      ['101000', 'CIENTO UN MIL'],
      ['1000000', 'UN MILLÓN'],
      ['1500000', 'UN MILLÓN QUINIENTOS MIL'],
      ['2000001', 'DOS MILLONES UNO'],
      ['21000000', 'VEINTIÚN MILLONES'],
      ['1000000000', 'MIL MILLONES'],
    ];
    for (const [monto, letras] of casos) {
      expect(montoEnLetras(monto, 'PEN')).toBe(`${letras} CON 00/100 SOLES`);
    }
  });

  it('céntimos siempre con 2 cifras', () => {
    expect(montoEnLetras('0.05', 'PEN')).toBe('CERO CON 05/100 SOLES');
    expect(montoEnLetras('12.5', 'PEN')).toBe('DOCE CON 50/100 SOLES');
  });
});
