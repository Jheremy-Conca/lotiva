import { describe, expect, it } from 'vitest';
import {
  datosAjusteSchema,
  estaVencido,
  numeroAjuste,
  proponerLotes,
  type LoteDisponible,
} from './ajustes.js';

const UUID = '00000000-0000-4000-8000-000000000001';
const SOLICITUD = '00000000-0000-4000-8000-000000000002';

// Ejemplo 2 aprobado: el lote A ingresó antes, aunque el B vence antes.
const A: LoteDisponible = {
  lote: 'A',
  vencimiento: '2027-06-30',
  cantidad: '10',
  ingresadoEn: '2026-12-01T15:00:00.000Z',
};
const B: LoteDisponible = {
  lote: 'B',
  vencimiento: '2027-03-31',
  cantidad: '15',
  ingresadoEn: '2026-12-10T15:00:00.000Z',
};
const HOY = '2026-12-23';

describe('proponerLotes (primero en entrar, primero en salir)', () => {
  it('ejemplo 2: una salida de 12 kg propone A 10 y B 2', () => {
    expect(proponerLotes([B, A], '12', HOY)).toEqual({
      lineas: [
        { lote: 'A', cantidad: '10' },
        { lote: 'B', cantidad: '2' },
      ],
      faltante: '0',
    });
  });

  it('si alcanza un lote, solo propone ese', () => {
    expect(proponerLotes([A, B], '4.5', HOY).lineas).toEqual([{ lote: 'A', cantidad: '4.5' }]);
  });

  it('no propone lotes vencidos y avisa lo que falta', () => {
    const vencido = { ...A, vencimiento: '2026-12-22' };
    expect(proponerLotes([vencido, B], '20', HOY)).toEqual({
      lineas: [{ lote: 'B', cantidad: '15' }],
      faltante: '5',
    });
  });

  it('un lote que vence hoy todavía sale', () => {
    expect(proponerLotes([{ ...A, vencimiento: HOY }], '1', HOY).lineas).toEqual([
      { lote: 'A', cantidad: '1' },
    ]);
  });

  it('salta los lotes sin stock', () => {
    expect(proponerLotes([{ ...A, cantidad: '0' }, B], '3', HOY).lineas).toEqual([
      { lote: 'B', cantidad: '3' },
    ]);
  });

  it('con el mismo ingreso, ordena por código de lote', () => {
    const C = { ...B, lote: 'C', ingresadoEn: A.ingresadoEn };
    expect(proponerLotes([C, A], '11', HOY).lineas).toEqual([
      { lote: 'A', cantidad: '10' },
      { lote: 'C', cantidad: '1' },
    ]);
  });
});

describe('estaVencido', () => {
  it('vence al terminar el día indicado', () => {
    expect(estaVencido('2026-12-22', HOY)).toBe(true);
    expect(estaVencido(HOY, HOY)).toBe(false);
    expect(estaVencido(null, HOY)).toBe(false);
  });
});

describe('numeroAjuste', () => {
  it('AJ y 8 dígitos', () => {
    expect(numeroAjuste(7)).toBe('AJ-00000007');
  });
});

describe('datosAjusteSchema', () => {
  const base = {
    almacenId: UUID,
    idSolicitud: SOLICITUD,
    motivo: 'Conteo de inicio',
  };

  it('entrada: lote en mayúsculas, vencimiento y costo opcionales', () => {
    const datos = datosAjusteSchema.parse({
      ...base,
      tipo: 'inventario_inicial',
      lineas: [{ productoId: UUID, cantidad: '10.500', lote: ' lt-1 ', vencimiento: '' }],
    });
    expect(datos.lineas[0]).toEqual({
      productoId: UUID,
      cantidad: '10.5',
      lote: 'LT-1',
      vencimiento: null,
      costoUnitario: null,
    });
  });

  it('salida: no lleva vencimiento ni costo', () => {
    const resultado = datosAjusteSchema.safeParse({
      ...base,
      tipo: 'merma',
      lineas: [
        {
          productoId: UUID,
          cantidad: '1',
          lote: 'A',
          vencimiento: '2027-01-01',
          costoUnitario: '2',
        },
      ],
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((i) => i.message)).toEqual([
      'En una salida no se escribe el vencimiento',
      'En una salida no se escribe el costo: sale al costo promedio',
    ]);
  });

  it('pide el motivo y al menos una línea', () => {
    const resultado = datosAjusteSchema.safeParse({
      ...base,
      tipo: 'salida',
      motivo: ' ',
      lineas: [],
    });
    expect(resultado.error?.issues.map((i) => i.message)).toEqual([
      'Escribe el motivo',
      'Agrega al menos un producto',
    ]);
  });

  it('rechaza un tipo desconocido', () => {
    expect(datosAjusteSchema.safeParse({ ...base, tipo: 'venta', lineas: [] }).success).toBe(false);
  });
});
