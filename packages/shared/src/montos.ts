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
 * Importe de una línea, sin IGV: cantidad × precio × (1 − descuento / 100), con 2 decimales.
 * La cantidad ya debe estar en la unidad del precio (presentaciones o unidad base).
 */
export function importeLinea(cantidad: string, precio: string, descuento: string): string {
  const c = aEntero(cantidad, DECIMALES_CANTIDAD);
  const p = aEntero(precio, DECIMALES_PRECIO);
  const resto = aEntero('100', DECIMALES_PORCENTAJE) - aEntero(descuento, DECIMALES_PORCENTAJE);
  if (resto < 0n) throw new Error('El descuento no puede pasar de 100 %');
  // El porcentaje suma 2 decimales más (dividir entre 100).
  const escala = DECIMALES_CANTIDAD + DECIMALES_PRECIO + DECIMALES_PORCENTAJE + 2;
  return aTextoFijo(redondear(c * p * resto, escala, DECIMALES_IMPORTE), DECIMALES_IMPORTE);
}

export interface Totales {
  subtotal: string;
  igv: string;
  total: string;
}

/** Subtotal (suma de importes), IGV sobre el subtotal y total, con 2 decimales. */
export function totales(importes: readonly string[], tasaIgv: string): Totales {
  const subtotal = importes.reduce((suma, i) => suma + aEntero(i, DECIMALES_IMPORTE), 0n);
  const escala = DECIMALES_IMPORTE + DECIMALES_PORCENTAJE + 2;
  const igv = redondear(
    subtotal * aEntero(tasaIgv, DECIMALES_PORCENTAJE),
    escala,
    DECIMALES_IMPORTE,
  );
  return {
    subtotal: aTextoFijo(subtotal, DECIMALES_IMPORTE),
    igv: aTextoFijo(igv, DECIMALES_IMPORTE),
    total: aTextoFijo(subtotal + igv, DECIMALES_IMPORTE),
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
      `${opciones.nombre[0]?.toUpperCase() ?? ''}${opciones.nombre.slice(1)} no válido: usa números, con hasta ${String(opciones.decimales)} decimales`,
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

/** Descuento en porcentaje, de 0 a 100. */
export const descuentoSchema = numeroSchema({
  nombre: 'el descuento',
  enteros: 3,
  decimales: DECIMALES_PORCENTAJE,
  minimo: 'cero',
  maximo: '100',
});

/** Tasa de IGV en porcentaje, de 0 a 100 (la confirma el contador). */
export const tasaIgvSchema = numeroSchema({
  nombre: 'la tasa de IGV',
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
