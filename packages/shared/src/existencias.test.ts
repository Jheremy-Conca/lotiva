import { describe, expect, it } from 'vitest';
import {
  diasParaVencer,
  estadoVencimiento,
  filtroLotesSchema,
  rangoVencimiento,
} from './existencias.js';

describe('vencimiento de lotes', () => {
  const hoy = '2026-12-24';

  it('cuenta los días que faltan, también cruzando de año', () => {
    expect(diasParaVencer('2026-12-24', hoy)).toBe(0);
    expect(diasParaVencer('2027-01-23', hoy)).toBe(30);
    expect(diasParaVencer('2026-12-23', hoy)).toBe(-1);
  });

  it('vencido si ya pasó su día; por vencer hasta 30 días; luego vigente', () => {
    expect(estadoVencimiento('2026-12-23', hoy)).toBe('vencido');
    expect(estadoVencimiento('2026-12-24', hoy)).toBe('por_vencer');
    expect(estadoVencimiento('2027-01-23', hoy)).toBe('por_vencer');
    expect(estadoVencimiento('2027-01-24', hoy)).toBe('vigente');
    expect(estadoVencimiento(null, hoy)).toBe('sin_vencimiento');
  });

  it('rango de cada filtro', () => {
    expect(rangoVencimiento('vencidos', hoy)).toEqual({ desde: null, hasta: '2026-12-23' });
    expect(rangoVencimiento('30', hoy)).toEqual({ desde: '2026-12-24', hasta: '2027-01-23' });
    expect(rangoVencimiento('90', hoy)).toEqual({ desde: '2026-12-24', hasta: '2027-03-24' });
  });

  it('valida el filtro', () => {
    expect(filtroLotesSchema.parse({ vence: '', pagina: '2' })).toEqual({ pagina: 2 });
    expect(filtroLotesSchema.safeParse({ vence: '45' }).success).toBe(false);
  });
});
