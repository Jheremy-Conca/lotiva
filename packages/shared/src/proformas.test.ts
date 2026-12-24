import { describe, expect, it } from 'vitest';
import {
  ESTADOS_ANULABLES,
  ESTADOS_CON_PRECIO_DE_REFERENCIA,
  ESTADOS_EDITABLES,
  ESTADOS_PROFORMA,
  anulacionProformaSchema,
  cambioConfiguracionProformasSchema,
  datosProformaSchema,
  diaEnLima,
  emisionProformaSchema,
  numeroProforma,
  sumarDias,
} from './proformas.js';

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
      // Textos del PDF (tarea 3f): si no se envían, quedan vacíos.
      textoEncabezado: null,
      textoPie: null,
    });
  });

  it('los textos del PDF se limpian; vacíos quedan sin texto y tienen un largo máximo', () => {
    const textos = (textoEncabezado: unknown, textoPie: unknown) =>
      cambioConfiguracionProformasSchema.safeParse({ ...VALIDA, textoEncabezado, textoPie });
    expect(textos('  Insumos ficticios ', 'Cuenta 000\nCCI 000').data).toMatchObject({
      textoEncabezado: 'Insumos ficticios',
      textoPie: 'Cuenta 000\nCCI 000',
    });
    expect(textos('   ', '').data).toMatchObject({ textoEncabezado: null, textoPie: null });
    expect(textos('a'.repeat(200), 'b'.repeat(1000)).success).toBe(true);
    expect(textos('a'.repeat(201), null).success).toBe(false);
    expect(textos(null, 'b'.repeat(1001)).success).toBe(false);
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

describe('fechas de Lima', () => {
  it('el día cambia a medianoche de Lima (UTC−5), no de UTC', () => {
    expect(diaEnLima(new Date('2026-12-24T04:59:59Z'))).toBe('2026-12-23');
    expect(diaEnLima(new Date('2026-12-24T05:00:00Z'))).toBe('2026-12-24');
  });

  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-23', 0)).toBe('2026-12-23');
    expect(sumarDias('2026-12-23', 15)).toBe('2027-01-07');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('datos de una proforma', () => {
  const CLIENTE = '00000000-0000-4000-8000-000000000001';
  const PRODUCTO = '00000000-0000-4000-8000-000000000002';
  const BASE = {
    clienteId: CLIENTE,
    moneda: 'PEN',
    diasVigencia: '7',
    condicionPago: ' Contado ',
    lineas: [{ productoId: PRODUCTO, cantidad: '400', precio: '2.80' }],
  };
  const errores = (datos: object) =>
    datosProformaSchema
      .safeParse({ ...BASE, ...datos })
      .error?.issues.map((i) => [i.path.join('.'), i.message]);

  it('acepta y limpia; en soles no guarda tipo de cambio', () => {
    expect(datosProformaSchema.parse({ ...BASE, tipoCambio: '3.75' })).toEqual({
      clienteId: CLIENTE,
      moneda: 'PEN',
      tipoCambio: null,
      diasVigencia: 7,
      condicionPago: 'Contado',
      // Desde la 3b, cada línea trae su descuento: vacío es 0 y sin motivo.
      lineas: [
        {
          productoId: PRODUCTO,
          cantidad: '400',
          precio: '2.8',
          descuento: '0',
          motivoDescuento: null,
        },
      ],
    });
  });

  it('en dólares pide el tipo de cambio, con hasta 3 decimales', () => {
    expect(errores({ moneda: 'USD' })).toEqual([['tipoCambio', 'Escribe el tipo de cambio']]);
    expect(
      datosProformaSchema.parse({ ...BASE, moneda: 'USD', tipoCambio: '3.751' }).tipoCambio,
    ).toBe('3.751');
    expect(errores({ moneda: 'USD', tipoCambio: '3.7512' })?.[0]?.[0]).toBe('tipoCambio');
  });

  it('la condición de pago vacía queda sin condición', () => {
    expect(datosProformaSchema.parse({ ...BASE, condicionPago: '  ' }).condicionPago).toBeNull();
  });

  it('pide al menos un producto, con cantidad y precio mayores que cero', () => {
    expect(errores({ lineas: [] })).toEqual([['lineas', 'Agrega al menos un producto']]);
    expect(errores({ lineas: [{ productoId: PRODUCTO, cantidad: '0', precio: '0' }] })).toEqual([
      ['lineas.0.cantidad', 'La cantidad debe ser mayor que cero'],
      ['lineas.0.precio', 'Debe ser mayor que cero'],
    ]);
  });

  it('vigencia de 0 a 365 días', () => {
    expect(datosProformaSchema.parse({ ...BASE, diasVigencia: '0' }).diasVigencia).toBe(0);
    expect(errores({ diasVigencia: '366' })).toEqual([['diasVigencia', 'No puede pasar de 365']]);
  });
});

describe('emitir y anular', () => {
  const version = '2026-12-23T15:00:00.000Z';

  it('emitir pide la versión que se vio', () => {
    expect(emisionProformaSchema.safeParse({ actualizadoEn: version }).success).toBe(true);
    expect(emisionProformaSchema.safeParse({}).success).toBe(false);
  });

  it('anular pide un motivo, sin espacios de sobra', () => {
    expect(anulacionProformaSchema.parse({ motivo: '  Cliente desistió ' })).toEqual({
      motivo: 'Cliente desistió',
    });
    expect(anulacionProformaSchema.safeParse({ motivo: '  ' }).success).toBe(false);
    expect(anulacionProformaSchema.safeParse({ motivo: 'x'.repeat(301) }).success).toBe(false);
  });

  it('sin aprobación previa: borrador y emitida, sin "por aprobar" ni "rechazada"', () => {
    expect(ESTADOS_PROFORMA).toEqual([
      'borrador',
      'emitida',
      'enviada',
      'aceptada',
      'vencida',
      'anulada',
    ]);
  });

  it('se editan borrador y emitida; se anula todo menos lo anulado', () => {
    expect([...ESTADOS_EDITABLES]).toEqual(['borrador', 'emitida']);
    expect(ESTADOS_ANULABLES).not.toContain('anulada');
    expect(ESTADOS_ANULABLES).toContain('emitida');
  });

  it('el precio de referencia sale de las emitidas, no de los borradores', () => {
    expect([...ESTADOS_CON_PRECIO_DE_REFERENCIA]).toEqual(['emitida', 'enviada', 'aceptada']);
  });
});
