import { describe, expect, it } from 'vitest';
import { compararCantidades } from './inventario.js';
import {
  datosPedidoSchema,
  disponibleParaReservar,
  numeroPedido,
  sumarPorProducto,
} from './pedidos.js';

describe('reserva de stock (ejemplo aprobado 3)', () => {
  it('25 kg en stock y el pedido A reserva 20: quedan 5 para el pedido B', () => {
    expect(disponibleParaReservar('25', '20')).toBe('5');
    // B pide 8: no alcanza.
    expect(compararCantidades('8', disponibleParaReservar('25', '20'))).toBe(1);
    // Anulado A, no queda nada reservado.
    expect(disponibleParaReservar('25', '0')).toBe('25');
  });

  it('nunca da menos de cero, aunque un lote reservado haya vencido', () => {
    expect(disponibleParaReservar('15', '20')).toBe('0');
  });

  it('suma por producto las líneas repetidas', () => {
    const suma = sumarPorProducto([
      { productoId: 'a', cantidad: '2.5' },
      { productoId: 'b', cantidad: '1' },
      { productoId: 'a', cantidad: '0.75' },
    ]);
    expect([...suma]).toEqual([
      ['a', '3.25'],
      ['b', '1'],
    ]);
  });
});

describe('datos del pedido', () => {
  it('numera con 8 cifras', () => {
    expect(numeroPedido(7)).toBe('PE-00000007');
  });

  it('pide proforma y almacén; la nota vacía es null', () => {
    const base = {
      proformaId: '00000000-0000-4000-8000-000000000001',
      almacenId: '00000000-0000-4000-8000-000000000002',
      idSolicitud: '00000000-0000-4000-8000-000000000003',
    };
    expect(datosPedidoSchema.parse({ ...base, nota: '  ' }).nota).toBeNull();
    expect(datosPedidoSchema.safeParse({ ...base, almacenId: '' }).error?.issues[0]?.message).toBe(
      'Elige el almacén',
    );
  });
});
