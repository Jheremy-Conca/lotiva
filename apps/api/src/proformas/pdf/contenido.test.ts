import type { Proforma } from '@lotiva/shared';
import { describe, expect, it } from 'vitest';
import { armarContenido, conDecimales } from './contenido.js';

const PROFORMA: Proforma = {
  id: '00000000-0000-4000-8000-000000000001',
  numero: 'PF01-00000027',
  estado: 'emitida',
  cliente: {
    id: '00000000-0000-4000-8000-000000000002',
    tipoDocumento: 'ruc',
    numeroDocumento: '20999999995',
    nombre: 'Cliente Ficticio Uno S.A.C.',
    direccion: null,
  },
  vendedor: { id: '00000000-0000-4000-8000-000000000003', nombre: 'Vale Prueba' },
  moneda: 'PEN',
  tipoCambio: null,
  fechaEmision: '2026-12-23',
  diasVigencia: 7,
  fechaVencimiento: '2026-12-30',
  condicionPago: 'Contado',
  tasaIgv: '18',
  lineas: [
    {
      productoId: '00000000-0000-4000-8000-000000000004',
      codigo: 'P-00001',
      descripcion: 'Ácido ficticio',
      unidad: 'g',
      cantidad: '400',
      precio: '2.8',
      descuento: '0',
      descuentoMonto: '0.00',
      motivoDescuento: null,
      descuentoPor: null,
      descuentoEn: null,
      importe: '1120.00',
    },
    {
      productoId: '00000000-0000-4000-8000-000000000005',
      codigo: 'P-00003',
      descripcion: 'Cera ficticia',
      unidad: 'kg',
      cantidad: '0.5',
      precio: '360',
      descuento: '0',
      descuentoMonto: '0.00',
      motivoDescuento: null,
      descuentoPor: null,
      descuentoEn: null,
      importe: '180.00',
    },
  ],
  descuentos: '0.00',
  gravado: '1930.00',
  igv: '347.40',
  total: '2277.40',
  descuento: { maximo: '0', tope: '5', estado: 'sin_descuento', aprobacion: null },
  emision: null,
  anulacion: null,
  actualizadoEn: '2026-12-23T15:00:00.000Z',
};

const EMPRESA = {
  razonSocial: 'Empresa Ficticia S.A.C.',
  nombreComercial: null,
  ruc: '20999999993',
  direccion: 'Av. Ficticia 123, Lima',
  textoEncabezado: null,
};

describe('contenido del PDF', () => {
  it('cantidades y precios con al menos 2 decimales y miles con coma', () => {
    expect(conDecimales('0.5')).toBe('0.50');
    expect(conDecimales('1500')).toBe('1,500.00');
    expect(conDecimales('2.8125')).toBe('2.8125');
    expect(conDecimales('0.125')).toBe('0.125');
  });

  it('como la proforma de ejemplo: unidad en palabras, fechas de Perú y total en letras', () => {
    const contenido = armarContenido(PROFORMA, EMPRESA, 'Cuenta ficticia 000-000');
    expect(contenido.numero).toBe('PF01 - 00000027');
    expect(contenido.marcaDeAgua).toBeNull();
    expect(contenido.cliente).toEqual({
      etiquetaDocumento: 'RUC',
      documento: '20999999995',
      nombre: 'Cliente Ficticio Uno S.A.C.',
      direccion: '—',
    });
    expect(contenido.datos).toEqual([
      ['F. EMISIÓN', '23/12/2026'],
      ['F. VENCIMIENTO', '30/12/2026'],
      ['MONEDA', 'SOLES'],
      ['COND. PAGO', 'Contado'],
      ['VENDEDOR', 'Vale Prueba'],
    ]);
    expect(contenido.lineas).toEqual([
      {
        codigo: 'P-00001',
        descripcion: 'Ácido ficticio',
        unidad: 'GRAMO',
        cantidad: '400.00',
        precio: '2.80',
        importe: '1,120.00',
      },
      {
        codigo: 'P-00003',
        descripcion: 'Cera ficticia',
        unidad: 'KILOGRAMO',
        cantidad: '0.50',
        precio: '360.00',
        importe: '180.00',
      },
    ]);
    expect(contenido.totalEnLetras).toBe('DOS MIL DOSCIENTOS SETENTA Y SIETE CON 40/100 SOLES');
    expect(contenido.totales).toEqual([
      ['GRAVADO', '1,930.00'],
      ['IGV 18 %', '347.40'],
      ['TOTAL', '2,277.40'],
    ]);
    expect(contenido.simbolo).toBe('S/');
    expect(contenido.textoPie).toBe('Cuenta ficticia 000-000');
  });

  it('con descuento: va debajo de la descripción y en los totales', () => {
    const [primera, segunda] = PROFORMA.lineas;
    if (!primera || !segunda) throw new Error('Faltan líneas en el ejemplo');
    const contenido = armarContenido(
      {
        ...PROFORMA,
        lineas: [
          {
            ...primera,
            descuento: '5',
            descuentoMonto: '56.00',
            motivoDescuento: 'Cliente frecuente',
            importe: '1064.00',
          },
          segunda,
        ],
        descuentos: '56.00',
        gravado: '1244.00',
        igv: '223.92',
        total: '1467.92',
      },
      EMPRESA,
      null,
    );
    expect(contenido.lineas[0]?.descripcion).toBe('Ácido ficticio\nDscto. 5 %: -56.00');
    expect(contenido.lineas[0]?.importe).toBe('1,064.00');
    expect(contenido.lineas[1]?.descripcion).toBe('Cera ficticia');
    expect(contenido.totales).toEqual([
      ['DESCUENTOS', '-56.00'],
      ['GRAVADO', '1,244.00'],
      ['IGV 18 %', '223.92'],
      ['TOTAL', '1,467.92'],
    ]);
  });

  it('en dólares muestra el tipo de cambio', () => {
    const contenido = armarContenido(
      { ...PROFORMA, moneda: 'USD', tipoCambio: '3.75' },
      EMPRESA,
      null,
    );
    expect(contenido.datos).toContainEqual(['MONEDA', 'DÓLARES AMERICANOS']);
    expect(contenido.datos).toContainEqual(['T. CAMBIO', '3.75']);
    expect(contenido.simbolo).toBe('US$');
  });

  it('marca de agua si todavía no está emitida o si está anulada', () => {
    const marca = (estado: Proforma['estado']) =>
      armarContenido({ ...PROFORMA, estado }, EMPRESA, null).marcaDeAgua;
    expect(marca('borrador')).toBe('BORRADOR – NO VÁLIDA');
    expect(marca('anulada')).toBe('ANULADA');
    expect(marca('emitida')).toBeNull();
    expect(marca('enviada')).toBeNull();
  });
});
