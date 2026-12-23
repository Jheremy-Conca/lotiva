import { describe, expect, it } from 'vitest';
import {
  formatearMonto,
  importeLinea,
  precioSchema,
  tasaIgvSchema,
  tipoCambioSchema,
  totales,
} from './montos.js';

// Ejemplos del plan del paso 3 (docs/decisiones/0012-precios-y-cotizaciones.md).
// Son ficticios, con la misma forma que una proforma real: cada insumo en su unidad.
describe('valor de venta de una línea (ejemplos del plan)', () => {
  it('400 g a 2.80 el gramo son 1120.00', () => {
    expect(importeLinea('400', '2.80')).toBe('1120.00');
  });

  it('15 kg a 42.00 el kg son 630.00', () => {
    expect(importeLinea('15', '42.00')).toBe('630.00');
  });

  it('0.50 kg a 360.00 el kg son 180.00', () => {
    expect(importeLinea('0.50', '360.00')).toBe('180.00');
  });

  it('2.5 L a 8.00 el litro son 20.00', () => {
    expect(importeLinea('2.5', '8.00')).toBe('20.00');
  });

  it('7 a 12.3456 son 86.42 (86.4192 redondeado)', () => {
    expect(importeLinea('7', '12.3456')).toBe('86.42');
  });

  it('la mitad sube: 1 a 10.005 son 10.01', () => {
    expect(importeLinea('1', '10.005')).toBe('10.01');
  });

  it('1 a 10.0049 son 10.00', () => {
    expect(importeLinea('1', '10.0049')).toBe('10.00');
  });
});

describe('totales (ejemplos del plan)', () => {
  it('gravado 1930.00 con IGV 18 %: IGV 347.40 y total 2277.40', () => {
    expect(totales(['1120.00', '630.00', '180.00'], '18')).toEqual({
      gravado: '1930.00',
      igv: '347.40',
      total: '2277.40',
    });
  });

  it('gravado 0.25 con IGV 18 %: IGV 0.05 (la mitad sube) y total 0.30', () => {
    expect(totales(['0.25'], '18')).toEqual({ gravado: '0.25', igv: '0.05', total: '0.30' });
  });
});

describe('importes y totales (más casos)', () => {
  it('no pierde precisión con cantidades y precios grandes', () => {
    expect(importeLinea('123456789012.123456', '9999.9999')).toBe('1234567877775555.66');
    expect(totales(['0.10', '0.20'], '0')).toEqual({
      gravado: '0.30',
      igv: '0.00',
      total: '0.30',
    });
  });

  it('sin líneas, todo es cero', () => {
    expect(totales([], '18')).toEqual({ gravado: '0.00', igv: '0.00', total: '0.00' });
  });

  it('acepta coma decimal y ceros de sobra', () => {
    expect(importeLinea('2,5', '010,00')).toBe('25.00');
  });

  it('rechaza valores que no son números', () => {
    expect(() => importeLinea('abc', '1')).toThrow('Número no válido');
    expect(() => importeLinea('1', '1.00001')).toThrow('demasiados decimales');
  });
});

describe('validación de lo que escribe la persona', () => {
  it('precio: mayor que cero y hasta 4 decimales', () => {
    expect(precioSchema.parse('12,30')).toBe('12.3');
    expect(precioSchema.safeParse('0').success).toBe(false);
    expect(precioSchema.safeParse('1.23456').success).toBe(false);
    expect(precioSchema.safeParse('-1').success).toBe(false);
  });

  it('tasa de IGV: de 0 a 100, hasta 2 decimales', () => {
    expect(tasaIgvSchema.parse('18')).toBe('18');
    expect(tasaIgvSchema.parse('0')).toBe('0');
    expect(tasaIgvSchema.safeParse('101').success).toBe(false);
    expect(tasaIgvSchema.safeParse('18.123').success).toBe(false);
  });

  it('tipo de cambio: mayor que cero y hasta 3 decimales', () => {
    expect(tipoCambioSchema.parse('3,745')).toBe('3.745');
    expect(tipoCambioSchema.safeParse('3.7451').success).toBe(false);
    expect(tipoCambioSchema.safeParse('0').success).toBe(false);
  });
});

describe('formato para mostrar', () => {
  it('soles y dólares, con miles y al menos 2 decimales', () => {
    expect(formatearMonto('1234.5', 'PEN')).toBe('S/ 1,234.50');
    expect(formatearMonto('0', 'USD')).toBe('US$ 0.00');
    expect(formatearMonto('1234567.891', 'PEN')).toBe('S/ 1,234,567.891');
  });
});
