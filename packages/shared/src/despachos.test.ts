import { describe, expect, it } from 'vitest';
import {
  datosDespachoSchema,
  numeroDespacho,
  proponerPorVencimiento,
  type LoteParaPropuesta,
} from './despachos.js';

const UUID = '00000000-0000-4000-8000-000000000001';
const HOY = '2026-12-24';

// Ejemplo 4 (docs/decisiones/0014): L1 ingresó primero pero vence después que L2; L0 venció.
const L0: LoteParaPropuesta = {
  loteId: '00000000-0000-4000-8000-0000000000a0',
  lote: 'L0',
  vencimiento: '2026-11-30',
  cantidad: '5',
  ingresadoEn: '2026-10-01T15:00:00.000Z',
};
const L1: LoteParaPropuesta = {
  loteId: '00000000-0000-4000-8000-0000000000a1',
  lote: 'L1',
  vencimiento: '2027-03-31',
  cantidad: '10',
  ingresadoEn: '2026-11-01T15:00:00.000Z',
};
const L2: LoteParaPropuesta = {
  loteId: '00000000-0000-4000-8000-0000000000a2',
  lote: 'L2',
  vencimiento: '2027-01-31',
  cantidad: '15',
  ingresadoEn: '2026-12-01T15:00:00.000Z',
};

describe('proponerPorVencimiento (primero el que vence antes)', () => {
  it('ejemplo 4: 20 kg propone L2 15 y L1 5, y no toca el vencido', () => {
    expect(proponerPorVencimiento([L0, L1, L2], '20', HOY)).toEqual({
      lineas: [
        { loteId: L2.loteId, cantidad: '15' },
        { loteId: L1.loteId, cantidad: '5' },
      ],
      faltante: '0',
    });
  });

  it('ejemplo 4: si solo quedan vencidos, todo es faltante', () => {
    expect(proponerPorVencimiento([L0], '3', HOY)).toEqual({ lineas: [], faltante: '3' });
  });

  it('los lotes sin vencimiento salen al final', () => {
    const sinFecha = { ...L1, loteId: UUID, lote: 'S', vencimiento: null };
    expect(proponerPorVencimiento([sinFecha, L1], '12', HOY).lineas).toEqual([
      { loteId: L1.loteId, cantidad: '10' },
      { loteId: UUID, cantidad: '2' },
    ]);
  });

  it('un lote que vence hoy todavía sale', () => {
    const hoy = { ...L2, vencimiento: HOY };
    expect(proponerPorVencimiento([L1, hoy], '1', HOY).lineas).toEqual([
      { loteId: L2.loteId, cantidad: '1' },
    ]);
  });

  it('con decimales, sin perder precisión', () => {
    expect(proponerPorVencimiento([L2, L1], '15.000001', HOY)).toEqual({
      lineas: [
        { loteId: L2.loteId, cantidad: '15' },
        { loteId: L1.loteId, cantidad: '0.000001' },
      ],
      faltante: '0',
    });
  });
});

describe('datosDespachoSchema', () => {
  it('pide al menos una línea', () => {
    const r = datosDespachoSchema.safeParse({ pedidoId: UUID, idSolicitud: UUID, lineas: [] });
    expect(r.success).toBe(false);
  });

  it('rechaza cantidades en cero y deja la nota vacía en null', () => {
    const malo = datosDespachoSchema.safeParse({
      pedidoId: UUID,
      idSolicitud: UUID,
      lineas: [{ productoId: UUID, loteId: UUID, cantidad: '0' }],
    });
    expect(malo.success).toBe(false);
    const bueno = datosDespachoSchema.parse({
      pedidoId: UUID,
      idSolicitud: UUID,
      nota: '  ',
      lineas: [{ productoId: UUID, loteId: UUID, cantidad: '2.50' }],
    });
    expect(bueno.nota).toBeNull();
    expect(bueno.lineas[0]?.cantidad).toBe('2.5');
  });

  it('numera DE-00000001', () => {
    expect(numeroDespacho(1)).toBe('DE-00000001');
  });
});
