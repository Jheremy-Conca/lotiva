import { z } from 'zod';
import { formatearCantidad, normalizarCantidad } from './unidades.js';

/**
 * Montos de las cotizaciones. Todo se calcula con enteros grandes sobre el texto,
 * sin `number` de JavaScript, para no perder centavos. La pantalla y la API usan
 * estas mismas funciones (ver docs/decisiones/0012-precios-y-cotizaciones.md).
 */

export const MONEDAS = ['PEN', 'USD'] as const;
export type Moneda = (typeof MONEDAS)[number];

export const SIMBOLOS_MONEDAS: Readonly<Record<Moneda, string>> = { PEN: 'S/', USD: 'US$' };
export const ETIQUETAS_MONEDAS: Readonly<Record<Moneda, string>> = {
  PEN: 'Soles (S/)',
  USD: 'Dólares (US$)',
};

export const DECIMALES_PRECIO = 4;
export const DECIMALES_IMPORTE = 2;
export const DECIMALES_PORCENTAJE = 2;
export const DECIMALES_TIPO_CAMBIO = 3;
const DECIMALES_CANTIDAD = 6;

/** Pasa un número escrito como texto a un entero con `escala` decimales: "1.5", 2 → 150n. */
function aEntero(texto: string, escala: number): bigint {
  const limpio = normalizarCantidad(texto);
  if (!/^\d+(\.\d+)?$/.test(limpio)) throw new Error(`Número no válido: ${texto}`);
  const [enteros = '0', decimales = ''] = limpio.split('.');
  if (decimales.length > escala) throw new Error(`${texto} tiene demasiados decimales`);
  return BigInt(enteros + decimales.padEnd(escala, '0'));
}

/** Entero con `escala` decimales a texto con exactamente esos decimales: 150n, 2 → "1.50". */
function aTextoFijo(valor: bigint, escala: number): string {
  const texto = valor.toString().padStart(escala + 1, '0');
  return escala === 0 ? texto : `${texto.slice(0, -escala)}.${texto.slice(-escala)}`;
}

/** Baja de `de` a `a` decimales redondeando la mitad hacia arriba (valores no negativos). */
function redondear(valor: bigint, de: number, a: number): bigint {
  const divisor = 10n ** BigInt(de - a);
  return (valor + divisor / 2n) / divisor;
}

/**
 * Valor de venta de una línea, sin IGV: cantidad × valor unitario, con 2 decimales.
 * La cantidad va en la unidad del producto, igual que el precio.
 */
export function importeLinea(cantidad: string, precio: string): string {
  const c = aEntero(cantidad, DECIMALES_CANTIDAD);
  const p = aEntero(precio, DECIMALES_PRECIO);
  return aTextoFijo(
    redondear(c * p, DECIMALES_CANTIDAD + DECIMALES_PRECIO, DECIMALES_IMPORTE),
    DECIMALES_IMPORTE,
  );
}

export interface ImporteConDescuento {
  /** Cantidad × valor unitario, con 2 decimales (antes del descuento). */
  bruto: string;
  /** Monto del descuento: bruto × porcentaje / 100, con 2 decimales. */
  descuento: string;
  /** Valor de venta de la línea: bruto − descuento. */
  importe: string;
}

/**
 * Valor de venta de una línea con descuento en porcentaje (ver decisión 0016):
 * bruto = cantidad × precio (2 decimales); descuento = bruto × % / 100 (2 decimales,
 * la mitad sube); importe = bruto − descuento. Sin descuento, importe = bruto.
 */
export function importeConDescuento(
  cantidad: string,
  precio: string,
  porcentaje: string,
): ImporteConDescuento {
  const bruto = aEntero(importeLinea(cantidad, precio), DECIMALES_IMPORTE);
  const p = aEntero(porcentaje, DECIMALES_PORCENTAJE);
  if (p > 100n * 10n ** BigInt(DECIMALES_PORCENTAJE)) {
    throw new Error(`Descuento mayor que 100 %: ${porcentaje}`);
  }
  const descuento = redondear(
    bruto * p,
    DECIMALES_IMPORTE + DECIMALES_PORCENTAJE + 2,
    DECIMALES_IMPORTE,
  );
  return {
    bruto: aTextoFijo(bruto, DECIMALES_IMPORTE),
    descuento: aTextoFijo(descuento, DECIMALES_IMPORTE),
    importe: aTextoFijo(bruto - descuento, DECIMALES_IMPORTE),
  };
}

/** Suma importes de 2 decimales: ["1.10", "2.05"] → "3.15". */
export function sumarImportes(importes: readonly string[]): string {
  return aTextoFijo(
    importes.reduce((suma, i) => suma + aEntero(i, DECIMALES_IMPORTE), 0n),
    DECIMALES_IMPORTE,
  );
}

/** Compara dos porcentajes escritos como texto: negativo, cero o positivo. */
export function compararPorcentajes(a: string, b: string): number {
  const x = aEntero(a, DECIMALES_PORCENTAJE);
  const y = aEntero(b, DECIMALES_PORCENTAJE);
  return x === y ? 0 : x < y ? -1 : 1;
}

/** El mayor de varios porcentajes ("0" si no hay ninguno). */
export function mayorPorcentaje(porcentajes: readonly string[]): string {
  return porcentajes.reduce(
    (mayor, p) => (compararPorcentajes(p, mayor) > 0 ? normalizarCantidad(p) : mayor),
    '0',
  );
}

export interface Totales {
  gravado: string;
  igv: string;
  total: string;
}

/** Gravado (suma de los valores de venta), IGV sobre el gravado y total, con 2 decimales. */
export function totales(importes: readonly string[], tasaIgv: string): Totales {
  const gravado = importes.reduce((suma, i) => suma + aEntero(i, DECIMALES_IMPORTE), 0n);
  const escala = DECIMALES_IMPORTE + DECIMALES_PORCENTAJE + 2;
  const igv = redondear(
    gravado * aEntero(tasaIgv, DECIMALES_PORCENTAJE),
    escala,
    DECIMALES_IMPORTE,
  );
  return {
    gravado: aTextoFijo(gravado, DECIMALES_IMPORTE),
    igv: aTextoFijo(igv, DECIMALES_IMPORTE),
    total: aTextoFijo(gravado + igv, DECIMALES_IMPORTE),
  };
}

/** Monto para mostrar: "1234.5", PEN → "S/ 1,234.50". Muestra al menos 2 decimales. */
export function formatearMonto(monto: string, moneda: Moneda): string {
  const [enteros = '0', decimales = ''] = normalizarCantidad(monto).split('.');
  return `${SIMBOLOS_MONEDAS[moneda]} ${formatearCantidad(`${enteros}.${decimales.padEnd(2, '0')}`)}`;
}

// Validación de lo que escribe la persona -------------------------------------------

function numeroSchema(opciones: {
  nombre: string;
  enteros: number;
  decimales: number;
  minimo: 'mayor_que_cero' | 'cero';
  maximo?: string;
}) {
  const formato = new RegExp(
    `^\\d{1,${String(opciones.enteros)}}(\\.\\d{1,${String(opciones.decimales)}})?$`,
  );
  let esquema = z
    .string({ error: `Escribe ${opciones.nombre}` })
    .transform(normalizarCantidad)
    .refine((valor) => valor !== '', `Escribe ${opciones.nombre}`)
    .refine(
      (valor) => formato.test(valor),
      `Usa solo números en ${opciones.nombre}, con hasta ${String(opciones.decimales)} decimales`,
    );
  if (opciones.minimo === 'mayor_que_cero') {
    esquema = esquema.refine((valor) => /[1-9]/.test(valor), 'Debe ser mayor que cero');
  }
  const { maximo } = opciones;
  if (maximo !== undefined) {
    esquema = esquema.refine(
      (valor) =>
        !formato.test(valor) ||
        aEntero(valor, opciones.decimales) <= aEntero(maximo, opciones.decimales),
      `No puede pasar de ${maximo}`,
    );
  }
  return esquema;
}

/** Precio unitario sin IGV: mayor que cero, hasta 4 decimales. */
export const precioSchema = numeroSchema({
  nombre: 'el precio',
  enteros: 12,
  decimales: DECIMALES_PRECIO,
  minimo: 'mayor_que_cero',
});

/** Tasa de IGV en porcentaje, de 0 a 100 (la confirma el contador). */
export const tasaIgvSchema = numeroSchema({
  nombre: 'la tasa de IGV',
  enteros: 3,
  decimales: DECIMALES_PORCENTAJE,
  minimo: 'cero',
  maximo: '100',
});

/** Descuento de una línea en porcentaje, de 0 a 100, hasta 2 decimales. */
export const descuentoSchema = numeroSchema({
  nombre: 'el descuento',
  enteros: 3,
  decimales: DECIMALES_PORCENTAJE,
  minimo: 'cero',
  maximo: '100',
});

/** Tipo de cambio en soles por dólar, hasta 3 decimales. */
export const tipoCambioSchema = numeroSchema({
  nombre: 'el tipo de cambio',
  enteros: 4,
  decimales: DECIMALES_TIPO_CAMBIO,
  minimo: 'mayor_que_cero',
});
