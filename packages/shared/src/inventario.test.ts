import { describe, expect, it } from 'vitest';
import {
  cantidadEnBase,
  compararCantidades,
  costoSalida,
  costoUnitarioBase,
  promedioPonderado,
  promedioTrasRetiro,
  restarCantidades,
  sumarCantidades,
} from './inventario.js';

// Ejemplo aprobado 1: costo promedio ponderado por producto, en soles, 4 decimales.
describe('costo promedio (ejemplo aprobado 1)', () => {
  it('10 kg a S/ 20 y luego 15 kg a S/ 24 dejan el promedio en S/ 22.40', () => {
    const primero = promedioPonderado('0', '0', '10', '20');
    expect(primero).toBe('20.0000');
    expect(promedioPonderado('10', primero, '15', '24')).toBe('22.4000');
  });

  it('5 kg a US$ 7 con tipo de cambio 3.750 cuestan S/ 26.25 el kg y dejan S/ 23.0417', () => {
    const costo = costoUnitarioBase('7', 'kg', 'kg', '3.750');
    expect(costo).toBe('26.2500');
    expect(promedioPonderado('25', '22.4000', '5', costo)).toBe('23.0417');
  });

  it('una salida de 8 kg cuesta S/ 184.33 y no cambia el promedio', () => {
    expect(costoSalida('8', '23.0417')).toBe('184.33');
  });

  it('sin stock previo, el promedio es el costo del ingreso', () => {
    expect(promedioPonderado('0', '23.0417', '3', '30')).toBe('30.0000');
  });
});

// Ejemplo aprobado 4: el producto se maneja en g y se compra en kg.
describe('unidades (ejemplo aprobado 4)', () => {
  it('2 kg a S/ 3,100 el kg entran como 2,000 g a S/ 3.10 el g', () => {
    expect(cantidadEnBase('2', 'kg', 'g')).toBe('2000');
    expect(costoUnitarioBase('3100', 'kg', 'g', null)).toBe('3.1000');
  });

  it('comprar en g un producto en kg multiplica el costo', () => {
    expect(cantidadEnBase('500', 'g', 'kg')).toBe('0.5');
    expect(costoUnitarioBase('0.25', 'g', 'kg', null)).toBe('250.0000');
  });

  it('redondea el costo a 4 decimales, la mitad hacia arriba', () => {
    expect(costoUnitarioBase('0.05', 'kg', 'g', null)).toBe('0.0001');
    expect(costoUnitarioBase('5.37', 'kg', 'g', null)).toBe('0.0054');
  });

  it('rechaza una cantidad que en la unidad del producto necesita más de 6 decimales', () => {
    expect(cantidadEnBase('0.0005', 'g', 'kg')).toBeNull();
  });
});

describe('anular un ingreso', () => {
  it('deshace el promedio del ingreso que se retira', () => {
    // 25 kg a 22.40 + 5 kg a 26.25 = 30 kg a 23.0417; retirar esos 5 kg vuelve a 22.40.
    expect(promedioTrasRetiro('30', '23.0417', '5', '26.25')).toBe('22.4000');
  });

  it('si no queda stock, conserva el último promedio', () => {
    expect(promedioTrasRetiro('5', '26.25', '5', '26.25')).toBe('26.2500');
  });

  it('si el cálculo daría cero o menos, conserva el promedio', () => {
    expect(promedioTrasRetiro('10', '1', '5', '3')).toBe('1.0000');
  });
});

describe('cantidades exactas', () => {
  it('suma, resta y compara sin perder decimales', () => {
    expect(sumarCantidades('0.1', '0.2')).toBe('0.3');
    expect(restarCantidades('25', '12')).toBe('13');
    expect(restarCantidades('0.3', '0.1')).toBe('0.2');
    expect(compararCantidades('13', '14')).toBe(-1);
    expect(compararCantidades('14.000', '14')).toBe(0);
    expect(compararCantidades('2', '1.999999')).toBe(1);
  });
});
