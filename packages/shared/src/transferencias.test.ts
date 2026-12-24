import { describe, expect, it } from 'vitest';
import { datosTransferenciaSchema, numeroTransferencia } from './transferencias.js';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const P = '00000000-0000-4000-8000-00000000000c';
const S = '00000000-0000-4000-8000-00000000000d';

const base = {
  origenId: A,
  destinoId: B,
  idSolicitud: S,
  lineas: [{ productoId: P, cantidad: '8', lote: ' b ' }],
};

describe('transferencias', () => {
  it('numera con TR y 8 dígitos', () => {
    expect(numeroTransferencia(7)).toBe('TR-00000007');
  });

  it('acepta una transferencia y deja la nota vacía en null', () => {
    const datos = datosTransferenciaSchema.parse({ ...base, nota: '  ' });
    expect(datos.nota).toBeNull();
    expect(datos.lineas[0]?.lote).toBe('B');
    expect(datosTransferenciaSchema.parse(base).nota).toBeNull();
  });

  it('no deja transferir al mismo almacén', () => {
    const resultado = datosTransferenciaSchema.safeParse({ ...base, destinoId: A });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe('El destino debe ser otro almacén');
  });

  it('pide al menos un producto y una cantidad mayor que cero', () => {
    expect(
      datosTransferenciaSchema.safeParse({ ...base, lineas: [] }).error?.issues[0]?.message,
    ).toBe('Agrega al menos un producto');
    expect(
      datosTransferenciaSchema.safeParse({
        ...base,
        lineas: [{ productoId: P, cantidad: '0', lote: 'B' }],
      }).success,
    ).toBe(false);
  });
});
