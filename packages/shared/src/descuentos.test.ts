import { describe, expect, it } from 'vitest';
import {
  compararPorcentajes,
  descuentoSchema,
  importeConDescuento,
  mayorPorcentaje,
} from './montos.js';
import { calcularProforma, estadoDescuento, lineaProformaSchema, superaTope } from './proformas.js';
import { cambioOpcionesVentasSchema } from './ventas.js';

// Ejemplos de la decisión 0016 (ficticios).
describe('importe con descuento', () => {
  it('7 a 12.3456 con 5 %: bruto 86.42, descuento 4.32, valor de venta 82.10', () => {
    expect(importeConDescuento('7', '12.3456', '5')).toEqual({
      bruto: '86.42',
      descuento: '4.32',
      importe: '82.10',
    });
  });

  it('la mitad sube: 10.00 con 12.25 % descuenta 1.23 (1.225)', () => {
    expect(importeConDescuento('1', '10', '12.25').descuento).toBe('1.23');
  });

  it('sin descuento, importe igual al bruto; con 100 %, cero', () => {
    expect(importeConDescuento('400', '2.80', '0')).toEqual({
      bruto: '1120.00',
      descuento: '0.00',
      importe: '1120.00',
    });
    expect(importeConDescuento('3', '5', '100').importe).toBe('0.00');
  });

  it('no acepta más de 100 %', () => {
    expect(() => importeConDescuento('1', '1', '100.01')).toThrow();
  });
});

describe('totales de la proforma con descuento', () => {
  it('el IGV va sobre el gravado ya descontado', () => {
    const calculo = calcularProforma(
      [
        { cantidad: '7', precio: '12.3456', descuento: '5' },
        { cantidad: '400', precio: '2.80', descuento: '0' },
      ],
      '18',
    );
    expect(calculo).toMatchObject({
      descuentos: '4.32',
      maximo: '5',
      gravado: '1202.10',
      igv: '216.38',
      total: '1418.48',
    });
  });
});

describe('tope', () => {
  it('igual al tope no pide aprobación; un centésimo más, sí', () => {
    expect(superaTope('5', '5')).toBe(false);
    expect(superaTope('5.01', '5')).toBe(true);
    expect(estadoDescuento('0', '5', false)).toBe('sin_descuento');
    expect(estadoDescuento('5', '5', false)).toBe('dentro_del_tope');
    expect(estadoDescuento('10', '5', false)).toBe('por_aprobar');
    expect(estadoDescuento('10', '5', true)).toBe('aprobado');
  });

  it('compara porcentajes como números, no como texto', () => {
    expect(compararPorcentajes('10', '9.5')).toBe(1);
    expect(mayorPorcentaje(['2', '10', '9.99'])).toBe('10');
    expect(mayorPorcentaje([])).toBe('0');
  });
});

describe('línea con descuento', () => {
  const base = { productoId: '00000000-0000-4000-8000-000000000001', cantidad: '1', precio: '1' };

  it('vacío es 0 y no guarda motivo', () => {
    expect(lineaProformaSchema.parse({ ...base, descuento: '', motivoDescuento: 'x' })).toEqual({
      ...base,
      descuento: '0',
      motivoDescuento: null,
    });
  });

  it('con descuento pide motivo; acepta coma decimal', () => {
    expect(lineaProformaSchema.safeParse({ ...base, descuento: '3' }).success).toBe(false);
    expect(
      lineaProformaSchema.parse({ ...base, descuento: '2,5', motivoDescuento: ' Cliente ' }),
    ).toMatchObject({ descuento: '2.5', motivoDescuento: 'Cliente' });
  });

  it('de 0 a 100, hasta 2 decimales', () => {
    for (const valor of ['0', '5', '99.99', '100']) {
      expect(descuentoSchema.safeParse(valor).success, valor).toBe(true);
    }
    for (const valor of ['100.01', '-1', '1.234', 'diez']) {
      expect(descuentoSchema.safeParse(valor).success, valor).toBe(false);
    }
  });
});

describe('opciones de ventas', () => {
  it('tope de 0 a 100 y días de 1 a 90', () => {
    const valida = { topeDescuento: '5', diasAvisoSolicitud: '3', diasAvisoProforma: 3 };
    expect(cambioOpcionesVentasSchema.parse(valida)).toEqual({
      topeDescuento: '5',
      diasAvisoSolicitud: 3,
      diasAvisoProforma: 3,
    });
    expect(cambioOpcionesVentasSchema.safeParse({ ...valida, diasAvisoSolicitud: 0 }).success).toBe(
      false,
    );
    expect(cambioOpcionesVentasSchema.safeParse({ ...valida, diasAvisoProforma: 91 }).success).toBe(
      false,
    );
    expect(cambioOpcionesVentasSchema.safeParse({ ...valida, topeDescuento: '101' }).success).toBe(
      false,
    );
  });
});
