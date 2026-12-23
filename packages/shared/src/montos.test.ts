import { describe, expect, it } from 'vitest';
import {
  descuentoSchema,
  formatearMonto,
  importeLinea,
  precioSchema,
  tasaIgvSchema,
  tipoCambioSchema,
  totales,
} from './montos.js';
import { convertir } from './unidades.js';

// Ejemplos del plan del paso 3 (docs/decisiones/0012-precios-y-cotizaciones.md).
describe('importe de una línea (ejemplos del plan)', () => {
  it('3 baldes a 250.50 son 751.50', () => {
    expect(importeLinea('3', '250.50', '0')).toBe('751.50');
  });

  it('70 g de un producto por kg, a 120 el kg, son 8.40', () => {
    expect(importeLinea(convertir('70', 'g', 'kg'), '120', '0')).toBe('8.40');
  });

  it('7 a 12.3456 son 86.42 (86.4192 redondeado)', () => {
    expect(importeLinea('7', '12.3456', '0')).toBe('86.42');
  });

  it('10 a 15.00 con 12.5 % de descuento son 131.25', () => {
    expect(importeLinea('10', '15.00', '12.5')).toBe('131.25');
  });

  it('la mitad sube: 1 a 10.005 son 10.01', () => {
    expect(importeLinea('1', '10.005', '0')).toBe('10.01');
  });

  it('1 a 10.0049 son 10.00', () => {
    expect(importeLinea('1', '10.0049', '0')).toBe('10.00');
  });

  it('con 100 % de descuento el importe es 0.00', () => {
    expect(importeLinea('2', '50.00', '100')).toBe('0.00');
  });
});

describe('totales (ejemplos del plan)', () => {
  it('subtotal 759.90 con IGV 18 %: IGV 136.78 y total 896.68', () => {
    expect(totales(['751.50', '8.40'], '18')).toEqual({
      subtotal: '759.90',
      igv: '136.78',
      total: '896.68',
    });
  });

  it('subtotal 0.25 con IGV 18 %: IGV 0.05 (la mitad sube) y total 0.30', () => {
    expect(totales(['0.25'], '18')).toEqual({ subtotal: '0.25', igv: '0.05', total: '0.30' });
  });
});

describe('importes y totales (más casos)', () => {
  it('no pierde precisión con cantidades y precios grandes', () => {
    expect(importeLinea('123456789012.123456', '9999.9999', '0')).toBe('1234567877775555.66');
    expect(totales(['0.10', '0.20'], '0')).toEqual({
      subtotal: '0.30',
      igv: '0.00',
      total: '0.30',
    });
  });

  it('sin líneas, todo es cero', () => {
    expect(totales([], '18')).toEqual({ subtotal: '0.00', igv: '0.00', total: '0.00' });
  });

  it('acepta coma decimal y ceros de sobra', () => {
    expect(importeLinea('2,5', '010,00', '10,0')).toBe('22.50');
  });

  it('rechaza valores que no son números', () => {
    expect(() => importeLinea('abc', '1', '0')).toThrow('Número no válido');
    expect(() => importeLinea('1', '1.00001', '0')).toThrow('demasiados decimales');
  });
});

describe('validación de lo que escribe la persona', () => {
  it('precio: mayor que cero y hasta 4 decimales', () => {
    expect(precioSchema.parse('12,30')).toBe('12.3');
    expect(precioSchema.safeParse('0').success).toBe(false);
    expect(precioSchema.safeParse('1.23456').success).toBe(false);
    expect(precioSchema.safeParse('-1').success).toBe(false);
  });

  it('descuento: de 0 a 100, hasta 2 decimales', () => {
    expect(descuentoSchema.parse('12,5')).toBe('12.5');
    expect(descuentoSchema.parse('0')).toBe('0');
    expect(descuentoSchema.safeParse('100.01').success).toBe(false);
    expect(descuentoSchema.safeParse('1.234').success).toBe(false);
  });

  it('tasa de IGV: de 0 a 100, hasta 2 decimales', () => {
    expect(tasaIgvSchema.parse('18')).toBe('18');
    expect(tasaIgvSchema.safeParse('101').success).toBe(false);
  });

  it('tipo de cambio: mayor que cero y hasta 3 decimales', () => {
    expect(tipoCambioSchema.parse('3,745')).toBe('3.745');
    expect(tipoCambioSchema.safeParse('3.7451').success).toBe(false);
    expect(tipoCambioSchema.safeParse('0').success).toBe(false);
  });
});

describe('formato para mostrar', () => {
  it('soles y dólares, con miles y 2 decimales', () => {
    expect(formatearMonto('1234.5', 'PEN')).toBe('S/ 1,234.50');
    expect(formatearMonto('0', 'USD')).toBe('US$ 0.00');
    expect(formatearMonto('1234567.891', 'PEN')).toBe('S/ 1,234,567.891');
  });
});
