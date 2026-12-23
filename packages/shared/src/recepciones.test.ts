import { describe, expect, it } from 'vitest';
import { datosRecepcionSchema, numeroRecepcion } from './recepciones.js';

const ID = '00000000-0000-4000-8000-000000000001';
const base = {
  ordenId: ID,
  idSolicitud: ID,
  factura: ' f001-123 ',
  guia: '',
  tipoCambio: '',
  notas: '',
  lineas: [{ lineaOrdenId: ID, cantidad: '2', lote: ' ab-01 ', vencimiento: '2027-06-30' }],
};

describe('numeroRecepcion', () => {
  it('rellena con ceros', () => {
    expect(numeroRecepcion(5)).toBe('RC-00000005');
  });
});

describe('datosRecepcionSchema', () => {
  it('pasa a mayúsculas el lote y la factura, y deja vacíos como null', () => {
    const datos = datosRecepcionSchema.parse(base);
    expect(datos.factura).toBe('F001-123');
    expect(datos.guia).toBeNull();
    expect(datos.tipoCambio).toBeNull();
    expect(datos.lineas[0]).toEqual({
      lineaOrdenId: ID,
      cantidad: '2',
      lote: 'AB-01',
      vencimiento: '2027-06-30',
    });
  });

  it('el vencimiento es opcional', () => {
    const datos = datosRecepcionSchema.parse({
      ...base,
      lineas: [{ ...base.lineas[0], vencimiento: '' }],
    });
    expect(datos.lineas[0]?.vencimiento).toBeNull();
  });

  it('pide la factura o la guía', () => {
    const resultado = datosRecepcionSchema.safeParse({ ...base, factura: '' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe('Escribe la factura o la guía del proveedor');
  });

  it('pide el lote y una cantidad mayor que cero', () => {
    const resultado = datosRecepcionSchema.safeParse({
      ...base,
      lineas: [{ ...base.lineas[0], lote: ' ', cantidad: '0' }],
    });
    expect(resultado.error?.issues.map((i) => i.message)).toEqual([
      'La cantidad debe ser mayor que cero',
      'Escribe el lote',
    ]);
  });
});
