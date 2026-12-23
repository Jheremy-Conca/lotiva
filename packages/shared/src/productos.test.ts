import { describe, expect, it } from 'vitest';
import { cambioPrecioListaSchema, codigoProducto, datosProductoSchema } from './productos.js';

describe('codigoProducto', () => {
  it('numera P-00001, P-00002…', () => {
    expect(codigoProducto(1)).toBe('P-00001');
    expect(codigoProducto(42)).toBe('P-00042');
    expect(codigoProducto(123456)).toBe('P-123456');
  });
});

describe('datosProductoSchema', () => {
  const errores = (datos: object) =>
    datosProductoSchema
      .safeParse({ nombre: 'Glicerina', unidadBase: 'kg', ...datos })
      .error?.issues.map((i) => [i.path.join('.'), i.message]);

  it('acepta un producto sin presentaciones ni categoría', () => {
    expect(
      datosProductoSchema.parse({ nombre: ' Glicerina ', unidadBase: 'kg', categoriaId: '' }),
    ).toEqual({ nombre: 'Glicerina', unidadBase: 'kg', categoriaId: null, presentaciones: [] });
  });

  it('normaliza la cantidad de cada presentación', () => {
    const datos = datosProductoSchema.parse({
      nombre: 'Glicerina',
      unidadBase: 'kg',
      presentaciones: [
        { nombre: 'Balde 20 kg', cantidad: '20', unidad: 'kg' },
        { nombre: 'Frasco 500 g', cantidad: '500,0', unidad: 'g' },
      ],
    });
    expect(datos.presentaciones.map((p) => p.cantidad)).toEqual(['20', '500']);
  });

  it('no mezcla volumen con un producto en kg', () => {
    expect(
      errores({ presentaciones: [{ nombre: 'Botella', cantidad: '500', unidad: 'ml' }] }),
    ).toEqual([['presentaciones.0.unidad', 'No se puede usar ml en un producto en kg']]);
  });

  it('las unidades van enteras', () => {
    expect(
      errores({
        unidadBase: 'unidad',
        presentaciones: [{ nombre: 'Caja', cantidad: '2.5', unidad: 'unidad' }],
      }),
    ).toEqual([['presentaciones.0.cantidad', 'Las unidades van enteras']]);
  });

  it('no repite el nombre de una presentación', () => {
    expect(
      errores({
        presentaciones: [
          { nombre: 'Balde', cantidad: '20', unidad: 'kg' },
          { nombre: 'balde', cantidad: '10', unidad: 'kg' },
        ],
      }),
    ).toEqual([['presentaciones.1.nombre', 'Ya hay otra presentación con ese nombre']]);
  });

  it('pide nombre, unidad y cantidad mayor que cero', () => {
    expect(
      datosProductoSchema
        .safeParse({ nombre: '', presentaciones: [{ nombre: 'X', cantidad: '0', unidad: 'kg' }] })
        .error?.issues.map((i) => i.path.join('.')),
    ).toEqual(['nombre', 'unidadBase', 'presentaciones.0.cantidad']);
  });
});

describe('cambioPrecioListaSchema', () => {
  const error = (datos: object) =>
    cambioPrecioListaSchema.safeParse(datos).error?.issues.map((i) => i.message);

  it('guarda el precio sin ceros de sobra y con su moneda', () => {
    expect(cambioPrecioListaSchema.parse({ precio: '2.80', moneda: 'PEN' })).toEqual({
      precio: '2.8',
      moneda: 'PEN',
    });
    expect(cambioPrecioListaSchema.parse({ precio: '12,3456', moneda: 'USD' })).toEqual({
      precio: '12.3456',
      moneda: 'USD',
    });
  });

  it('con el precio vacío, quita el precio de lista', () => {
    expect(cambioPrecioListaSchema.parse({ precio: '', moneda: 'PEN' })).toBeNull();
    expect(cambioPrecioListaSchema.parse({ precio: '  ', moneda: 'USD' })).toBeNull();
    expect(cambioPrecioListaSchema.parse({ precio: null, moneda: 'PEN' })).toBeNull();
  });

  it('rechaza precios en cero, negativos, con más de 4 decimales o sin moneda', () => {
    expect(error({ precio: '0', moneda: 'PEN' })).toEqual(['Debe ser mayor que cero']);
    expect(error({ precio: '-1', moneda: 'PEN' })).toEqual([
      'Usa solo números en el precio, con hasta 4 decimales',
    ]);
    expect(error({ precio: '1.23456', moneda: 'PEN' })).toEqual([
      'Usa solo números en el precio, con hasta 4 decimales',
    ]);
    expect(error({ precio: '1', moneda: 'EUR' })).toEqual(['Elige la moneda']);
  });
});
