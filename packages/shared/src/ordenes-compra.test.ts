import { describe, expect, it } from 'vitest';
import {
  ESTADOS_ANULABLES_ORDEN_COMPRA,
  ESTADOS_EDITABLES_ORDEN_COMPRA,
  datosOrdenCompraSchema,
  numeroOrdenCompra,
} from './ordenes-compra.js';

const ID = '00000000-0000-4000-8000-000000000001';
const base = {
  proveedorId: ID,
  almacenId: ID,
  moneda: 'PEN',
  tipoCambio: '',
  fechaEntrega: '',
  condicionPago: '',
  notas: '',
  lineas: [{ productoId: ID, unidad: 'kg', cantidad: '2', precio: '3100' }],
};

describe('numeroOrdenCompra', () => {
  it('rellena con ceros', () => {
    expect(numeroOrdenCompra(27)).toBe('OC-00000027');
  });
});

describe('datosOrdenCompraSchema', () => {
  it('acepta una orden en soles y deja vacíos como null', () => {
    const datos = datosOrdenCompraSchema.parse(base);
    expect(datos.tipoCambio).toBeNull();
    expect(datos.fechaEntrega).toBeNull();
    expect(datos.condicionPago).toBeNull();
    expect(datos.notas).toBeNull();
    expect(datos.lineas[0]).toEqual({
      productoId: ID,
      unidad: 'kg',
      cantidad: '2',
      precio: '3100',
    });
  });

  it('en dólares pide el tipo de cambio', () => {
    const r = datosOrdenCompraSchema.safeParse({ ...base, moneda: 'USD' });
    expect(r.error?.issues[0]?.message).toBe('Escribe el tipo de cambio');
    expect(
      datosOrdenCompraSchema.parse({ ...base, moneda: 'USD', tipoCambio: '3.750' }).tipoCambio,
    ).toBe('3.75');
  });

  it('en soles descarta el tipo de cambio', () => {
    expect(datosOrdenCompraSchema.parse({ ...base, tipoCambio: '3.75' }).tipoCambio).toBeNull();
  });

  it('pide al menos un producto y cantidades y precios válidos', () => {
    expect(
      datosOrdenCompraSchema.safeParse({ ...base, lineas: [] }).error?.issues[0]?.message,
    ).toBe('Agrega al menos un producto');
    const r = datosOrdenCompraSchema.safeParse({
      ...base,
      lineas: [{ productoId: ID, unidad: 'kg', cantidad: '0', precio: '-1' }],
    });
    expect(r.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'lineas.0.cantidad',
      'lineas.0.precio',
    ]);
  });

  it('valida la fecha de entrega', () => {
    expect(datosOrdenCompraSchema.safeParse({ ...base, fechaEntrega: '2027-02-30' }).success).toBe(
      false,
    );
    expect(datosOrdenCompraSchema.parse({ ...base, fechaEntrega: '2027-01-15' }).fechaEntrega).toBe(
      '2027-01-15',
    );
  });
});

describe('estados', () => {
  it('con algo recibido ya no se edita ni se anula', () => {
    expect(ESTADOS_EDITABLES_ORDEN_COMPRA).not.toContain('recibida_parcial');
    expect(ESTADOS_ANULABLES_ORDEN_COMPRA).not.toContain('recibida_parcial');
    expect(ESTADOS_ANULABLES_ORDEN_COMPRA).not.toContain('anulada');
  });
});
