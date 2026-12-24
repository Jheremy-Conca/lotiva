import { DECIMALES_IMPORTE, DECIMALES_PRECIO, DECIMALES_TIPO_CAMBIO } from './montos.js';
import { DECIMALES_CANTIDAD, convertir, normalizarCantidad, type Unidad } from './unidades.js';

/**
 * Cálculos del inventario (paso 4). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Todo con enteros grandes sobre el texto, sin `number` de JavaScript.
 *
 * - Las cantidades van en la unidad base del producto, con hasta 6 decimales.
 * - El costo es por unidad base, en soles, con 4 decimales.
 * - El costo promedio ponderado es por producto (todos los almacenes juntos).
 */

export const DECIMALES_COSTO = DECIMALES_PRECIO;

/** Texto → entero con `escala` decimales. Falla si tiene más decimales. */
function aEntero(texto: string, escala: number): bigint {
  const limpio = normalizarCantidad(texto);
  const negativo = limpio.startsWith('-');
  const valor = negativo ? limpio.slice(1) : limpio;
  if (!/^\d+(\.\d+)?$/.test(valor)) throw new Error(`Número no válido: ${texto}`);
  const [enteros = '0', decimales = ''] = valor.split('.');
  if (decimales.length > escala) throw new Error(`${texto} tiene demasiados decimales`);
  const entero = BigInt(enteros + decimales.padEnd(escala, '0'));
  return negativo ? -entero : entero;
}

/** Entero con `escala` decimales → texto con exactamente esos decimales. */
function aTextoFijo(valor: bigint, escala: number): string {
  const signo = valor < 0n ? '-' : '';
  const texto = (valor < 0n ? -valor : valor).toString().padStart(escala + 1, '0');
  return `${signo}${escala === 0 ? texto : `${texto.slice(0, -escala)}.${texto.slice(-escala)}`}`;
}

/** Entero con `escala` decimales → texto sin ceros de sobra. */
function aTexto(valor: bigint, escala: number): string {
  const fijo = aTextoFijo(valor, escala);
  if (!fijo.includes('.')) return fijo;
  return fijo.replace(/0+$/, '').replace(/\.$/, '');
}

/** a / b redondeando la mitad hacia arriba (a ≥ 0, b > 0). */
function dividir(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

const cantidad = (texto: string) => aEntero(texto, DECIMALES_CANTIDAD);
const costo = (texto: string) => aEntero(texto, DECIMALES_COSTO);

export function sumarCantidades(a: string, b: string): string {
  return aTexto(cantidad(a) + cantidad(b), DECIMALES_CANTIDAD);
}

export function restarCantidades(a: string, b: string): string {
  return aTexto(cantidad(a) - cantidad(b), DECIMALES_CANTIDAD);
}

/** Cantidad por un número entero de veces (24 envases de 1.5 kg = 36 kg). */
export function multiplicarCantidad(a: string, veces: number): string {
  if (!Number.isSafeInteger(veces) || veces < 0) throw new Error('Veces no válidas');
  return aTexto(cantidad(a) * BigInt(veces), DECIMALES_CANTIDAD);
}

/** -1, 0 o 1. */
export function compararCantidades(a: string, b: string): -1 | 0 | 1 {
  const x = cantidad(a);
  const y = cantidad(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/**
 * Cantidad comprada pasada a la unidad del producto (2 kg → "2000" g).
 * Devuelve null si allí necesitaría más de 6 decimales.
 */
export function cantidadEnBase(valor: string, unidad: Unidad, base: Unidad): string | null {
  const convertida = convertir(valor, unidad, base);
  const decimales = convertida.split('.')[1] ?? '';
  return decimales.length > DECIMALES_CANTIDAD ? null : convertida;
}

/**
 * Costo en soles por unidad base, con 4 decimales: precio de compra por su
 * unidad × tipo de cambio (si es en dólares) ÷ unidades base que hay en una de compra.
 */
export function costoUnitarioBase(
  precio: string,
  unidad: Unidad,
  base: Unidad,
  tipoCambio: string | null,
): string {
  // Cuántas unidades de compra hay en una unidad base (1 g = 0.001 kg). Exacto con 12 decimales.
  const ESCALA_FACTOR = 12;
  const factor = aEntero(convertir('1', base, unidad), ESCALA_FACTOR);
  const tc = aEntero(tipoCambio ?? '1', DECIMALES_TIPO_CAMBIO);
  const producto = aEntero(precio, DECIMALES_PRECIO) * tc * factor;
  const escala = DECIMALES_PRECIO + DECIMALES_TIPO_CAMBIO + ESCALA_FACTOR;
  return aTextoFijo(dividir(producto, 10n ** BigInt(escala - DECIMALES_COSTO)), DECIMALES_COSTO);
}

/** Costo total de una cantidad a un costo unitario, con 2 decimales (8 kg × 23.0417 = 184.33). */
export function costoSalida(valor: string, costoUnitario: string): string {
  const total = cantidad(valor) * costo(costoUnitario);
  const escala = DECIMALES_CANTIDAD + DECIMALES_COSTO - DECIMALES_IMPORTE;
  return aTextoFijo(dividir(total, 10n ** BigInt(escala)), DECIMALES_IMPORTE);
}

/**
 * Promedio ponderado tras un ingreso:
 * (stock × promedio + ingreso × costo) ÷ (stock + ingreso), con 4 decimales.
 */
export function promedioPonderado(
  stock: string,
  promedio: string,
  ingreso: string,
  costoIngreso: string,
): string {
  const valor = cantidad(stock) * costo(promedio) + cantidad(ingreso) * costo(costoIngreso);
  const total = cantidad(stock) + cantidad(ingreso);
  if (total <= 0n) return aTextoFijo(costo(promedio), DECIMALES_COSTO);
  return aTextoFijo(dividir(valor, total), DECIMALES_COSTO);
}

/**
 * Promedio al retirar un ingreso anulado, a su mismo costo. Si no queda stock,
 * o el cálculo diera cero o menos (hubo otros movimientos), conserva el promedio.
 */
export function promedioTrasRetiro(
  stock: string,
  promedio: string,
  retiro: string,
  costoRetiro: string,
): string {
  const actual = costo(promedio);
  const restante = cantidad(stock) - cantidad(retiro);
  const valor = cantidad(stock) * actual - cantidad(retiro) * costo(costoRetiro);
  if (restante <= 0n || valor <= 0n) return aTextoFijo(actual, DECIMALES_COSTO);
  return aTextoFijo(dividir(valor, restante), DECIMALES_COSTO);
}
