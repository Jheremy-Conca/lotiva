import { describe, expect, it } from 'vitest';
import {
  cantidadSchema,
  compatibles,
  convertir,
  formatearCantidad,
  normalizarCantidad,
  validarCantidadEnUnidad,
} from './unidades.js';

// Ejemplos aprobados en el plan del paso 2.
describe('convertir (ejemplos aprobados)', () => {
  it('70 g en un producto en kg son 0.07 kg', () => {
    expect(convertir('70', 'g', 'kg')).toBe('0.07');
  });

  it('1 g en un producto en kg es 0.001 kg', () => {
    expect(convertir('1', 'g', 'kg')).toBe('0.001');
  });

  it('un balde de 20 kg equivale a 20000 g', () => {
    expect(convertir('20', 'kg', 'g')).toBe('20000');
  });

  it('250 ml en un producto en L son 0.25 L', () => {
    expect(convertir('250', 'ml', 'L')).toBe('0.25');
  });

  it('5 ml en un producto en kg no se permite: volumen y peso no se mezclan', () => {
    expect(compatibles('ml', 'kg')).toBe(false);
    expect(() => convertir('5', 'ml', 'kg')).toThrow('No se puede convertir ml a kg');
  });

  it('2.5 unidad no se permite: las unidades van enteras', () => {
    expect(validarCantidadEnUnidad('2.5', 'unidad')).toBe('Las unidades van enteras');
    expect(validarCantidadEnUnidad('3', 'unidad')).toBeNull();
  });
});

describe('convertir (más casos)', () => {
  it('no pierde decimales ni usa números de coma flotante', () => {
    expect(convertir('0.1', 'kg', 'g')).toBe('100');
    expect(convertir('0.000001', 'kg', 'g')).toBe('0.001');
    expect(convertir('0.5', 'g', 'kg')).toBe('0.0005');
    expect(convertir('123456789012.123456', 'L', 'L')).toBe('123456789012.123456');
  });

  it('peso con peso, volumen con volumen, unidad con unidad', () => {
    expect(compatibles('g', 'kg')).toBe(true);
    expect(compatibles('L', 'ml')).toBe(true);
    expect(compatibles('unidad', 'unidad')).toBe(true);
    expect(compatibles('unidad', 'g')).toBe(false);
  });
});

describe('cantidades escritas por la persona', () => {
  it('acepta coma o punto decimal y quita ceros de sobra', () => {
    expect(normalizarCantidad('0,5')).toBe('0.5');
    expect(normalizarCantidad(' 020.500 ')).toBe('20.5');
    expect(normalizarCantidad('70')).toBe('70');
  });

  it('valida: mayor que cero, hasta 6 decimales', () => {
    expect(cantidadSchema.parse('1,25')).toBe('1.25');
    expect(cantidadSchema.safeParse('0').success).toBe(false);
    expect(cantidadSchema.safeParse('-1').success).toBe(false);
    expect(cantidadSchema.safeParse('1.1234567').success).toBe(false);
    expect(cantidadSchema.safeParse('1,000.5').success).toBe(false);
    expect(cantidadSchema.safeParse('abc').success).toBe(false);
  });

  it('se muestra con separador de miles', () => {
    expect(formatearCantidad('20000')).toBe('20,000');
    expect(formatearCantidad('1234567.25')).toBe('1,234,567.25');
    expect(formatearCantidad('0.07')).toBe('0.07');
  });
});
