import { describe, expect, it } from 'vitest';
import { filtroKardexSchema, periodoEnLima } from './kardex.js';

const producto = '00000000-0000-4000-8000-000000000001';

describe('filtro del kardex', () => {
  it('pide el producto, normaliza el lote e ignora los vacíos', () => {
    expect(filtroKardexSchema.safeParse({}).success).toBe(false);
    expect(
      filtroKardexSchema.parse({ productoId: producto, lote: ' c-1 ', tipo: '', desde: '' }),
    ).toEqual({ productoId: producto, lote: 'C-1', pagina: 1 });
  });

  it('rechaza un tipo desconocido y fechas al revés', () => {
    expect(filtroKardexSchema.safeParse({ productoId: producto, tipo: 'venta' }).success).toBe(
      false,
    );
    const alReves = filtroKardexSchema.safeParse({
      productoId: producto,
      desde: '2026-12-10',
      hasta: '2026-12-01',
    });
    expect(alReves.error?.issues[0]?.message).toBe(
      'La fecha inicial no puede ser posterior a la final',
    );
  });

  it('el periodo abarca los días completos de Lima (UTC−5)', () => {
    expect(periodoEnLima('2026-12-01', '2026-12-24')).toEqual({
      gte: new Date('2026-12-01T05:00:00Z'),
      lt: new Date('2026-12-25T05:00:00Z'),
    });
    expect(periodoEnLima()).toEqual({});
  });
});
