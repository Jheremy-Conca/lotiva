import { describe, expect, it } from 'vitest';
import {
  cuentasFraccionamiento,
  datosFraccionamientoSchema,
  numeroFraccionamiento,
} from './fraccionamientos.js';
import { multiplicarCantidad } from './inventario.js';

const U = (fin: string) => `00000000-0000-4000-8000-00000000000${fin}`;
const base = {
  almacenId: U('a'),
  productoId: U('b'),
  lote: ' c ',
  presentacionId: U('c'),
  envases: '24',
  merma: '0.8',
  idSolicitud: U('d'),
};

describe('fraccionamiento', () => {
  it('numera con FR y 8 dígitos', () => {
    expect(numeroFraccionamiento(7)).toBe('FR-00000007');
  });

  it('ejemplo aprobado 5: saco de 25 kg, 24 bolsas de 1 kg y 0.8 kg de merma → quedan 24.2 kg', () => {
    expect(
      cuentasFraccionamiento({ stock: '25', contenido: '1', envases: 24, merma: '0.8' }),
    ).toEqual({ enEnvases: '24', usado: '24.8', queda: '24.2', aGranel: '0.2', alcanza: true });
  });

  it('no alcanza si envases y merma suman más que el lote', () => {
    expect(
      cuentasFraccionamiento({ stock: '25', contenido: '1', envases: 25, merma: '0.1' }),
    ).toMatchObject({ usado: '25.1', alcanza: false });
    expect(
      cuentasFraccionamiento({ stock: '25', contenido: '1', envases: 25, merma: '0' }),
    ).toMatchObject({ queda: '25', aGranel: '0', alcanza: true });
  });

  it('multiplica cantidades con decimales sin redondear', () => {
    expect(multiplicarCantidad('0.25', 3)).toBe('0.75');
    expect(multiplicarCantidad('250', 4)).toBe('1000');
  });

  it('valida los datos: envases enteros, merma vacía es cero, lote en mayúsculas', () => {
    const datos = datosFraccionamientoSchema.parse({ ...base, merma: '', nota: ' ' });
    expect(datos).toMatchObject({ envases: 24, merma: '0', lote: 'C', nota: null });
    const mensajes = (extra: object) =>
      datosFraccionamientoSchema
        .safeParse({ ...base, ...extra })
        .error?.issues.map((i) => i.message);
    expect(mensajes({ envases: '2.5' })).toEqual(['Los envases van sin decimales']);
    expect(mensajes({ envases: '0' })).toEqual(['Arma al menos un envase']);
    expect(mensajes({ merma: '-1' })?.[0]).toMatch(/^Merma no válida/);
  });
});
