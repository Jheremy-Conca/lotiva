import type { Moneda } from './montos.js';
import { normalizarCantidad } from './unidades.js';

/**
 * Total en letras para las proformas: "DOS MIL DOSCIENTOS SETENTA Y SIETE CON 40/100 SOLES".
 * Trabaja con enteros grandes sobre el texto, sin `number` de JavaScript.
 */

const NOMBRES_MONEDAS: Readonly<Record<Moneda, string>> = {
  PEN: 'SOLES',
  USD: 'DÓLARES AMERICANOS',
};

const UNIDADES = [
  'CERO',
  'UNO',
  'DOS',
  'TRES',
  'CUATRO',
  'CINCO',
  'SEIS',
  'SIETE',
  'OCHO',
  'NUEVE',
  'DIEZ',
  'ONCE',
  'DOCE',
  'TRECE',
  'CATORCE',
  'QUINCE',
  'DIECISÉIS',
  'DIECISIETE',
  'DIECIOCHO',
  'DIECINUEVE',
  'VEINTE',
  'VEINTIUNO',
  'VEINTIDÓS',
  'VEINTITRÉS',
  'VEINTICUATRO',
  'VEINTICINCO',
  'VEINTISÉIS',
  'VEINTISIETE',
  'VEINTIOCHO',
  'VEINTINUEVE',
];
const DECENAS = [
  '',
  '',
  '',
  'TREINTA',
  'CUARENTA',
  'CINCUENTA',
  'SESENTA',
  'SETENTA',
  'OCHENTA',
  'NOVENTA',
];
const CENTENAS = [
  '',
  'CIENTO',
  'DOSCIENTOS',
  'TRESCIENTOS',
  'CUATROCIENTOS',
  'QUINIENTOS',
  'SEISCIENTOS',
  'SETECIENTOS',
  'OCHOCIENTOS',
  'NOVECIENTOS',
];

/** De 1 a 999. */
function hastaMil(n: number): string {
  if (n === 100) return 'CIEN';
  const centenas = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (centenas > 0) partes.push(CENTENAS[centenas] ?? '');
  if (resto > 0) {
    if (resto < 30) partes.push(UNIDADES[resto] ?? '');
    else {
      const unidad = resto % 10;
      const decena = DECENAS[Math.floor(resto / 10)] ?? '';
      partes.push(unidad === 0 ? decena : `${decena} Y ${UNIDADES[unidad] ?? ''}`);
    }
  }
  return partes.join(' ');
}

/** Delante de "mil" o "millones", "uno" pasa a "un" y "veintiuno" a "veintiún". */
function apocope(texto: string): string {
  if (texto.endsWith('VEINTIUNO')) return `${texto.slice(0, -'VEINTIUNO'.length)}VEINTIÚN`;
  if (texto === 'UNO' || texto.endsWith(' UNO')) return `${texto.slice(0, -3)}UN`;
  return texto;
}

function letras(n: bigint): string {
  if (n === 0n) return 'CERO';
  const partes: string[] = [];
  const millones = n / 1_000_000n;
  const resto = n % 1_000_000n;
  if (millones > 0n) {
    partes.push(millones === 1n ? 'UN MILLÓN' : `${apocope(letras(millones))} MILLONES`);
  }
  const miles = Number(resto / 1000n);
  const unidades = Number(resto % 1000n);
  if (miles > 0) partes.push(miles === 1 ? 'MIL' : `${apocope(hastaMil(miles))} MIL`);
  if (unidades > 0) partes.push(hastaMil(unidades));
  return partes.join(' ');
}

/** Monto con hasta 2 decimales, como texto: "2277.40", "PEN" → "DOS MIL ... CON 40/100 SOLES". */
export function montoEnLetras(monto: string, moneda: Moneda): string {
  const limpio = normalizarCantidad(monto);
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) throw new Error(`Monto no válido: ${monto}`);
  const [enteros = '0', decimales = ''] = limpio.split('.');
  return `${letras(BigInt(enteros))} CON ${decimales.padEnd(2, '0')}/100 ${NOMBRES_MONEDAS[moneda]}`;
}
