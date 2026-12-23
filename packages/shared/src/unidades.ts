import { z } from 'zod';

/**
 * Unidades fijas del sistema. Cada producto tiene una unidad base y se puede
 * usar cualquier cantidad en una unidad del mismo tipo (peso con peso, volumen
 * con volumen). Peso y volumen no se mezclan: eso necesitaría la densidad.
 */
export const UNIDADES = ['g', 'kg', 'ml', 'L', 'unidad'] as const;
export type Unidad = (typeof UNIDADES)[number];

export const ETIQUETAS_UNIDADES: Readonly<Record<Unidad, string>> = {
  g: 'g (gramo)',
  kg: 'kg (kilogramo)',
  ml: 'ml (mililitro)',
  L: 'L (litro)',
  unidad: 'unidad',
};

type Magnitud = 'peso' | 'volumen' | 'conteo';

/** Tipo de cada unidad y cuántas de la menor de su tipo contiene (1 kg = 1000 g). */
const DEFINICION: Readonly<Record<Unidad, { magnitud: Magnitud; factor: bigint }>> = {
  g: { magnitud: 'peso', factor: 1n },
  kg: { magnitud: 'peso', factor: 1000n },
  ml: { magnitud: 'volumen', factor: 1n },
  L: { magnitud: 'volumen', factor: 1000n },
  unidad: { magnitud: 'conteo', factor: 1n },
};

export function compatibles(a: Unidad, b: Unidad): boolean {
  return DEFINICION[a].magnitud === DEFINICION[b].magnitud;
}

/** Unidades en las que se puede expresar una cantidad de un producto con esta unidad base. */
export function unidadesCompatibles(base: Unidad): Unidad[] {
  return UNIDADES.filter((unidad) => compatibles(unidad, base));
}

export const DECIMALES_CANTIDAD = 6;
const ENTEROS_CANTIDAD = 12;
const CANTIDAD = new RegExp(
  `^\\d{1,${String(ENTEROS_CANTIDAD)}}(\\.\\d{1,${String(DECIMALES_CANTIDAD)}})?$`,
);

/**
 * Cantidad escrita por una persona, como texto: acepta coma o punto decimal y
 * quita espacios y ceros de sobra ("020,50" → "20.5"). Si no es un número, la
 * devuelve sin cambios para que la validación diga qué está mal.
 */
export function normalizarCantidad(valor: string): string {
  const limpio = valor.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return limpio;
  const [enteros = '0', decimales = ''] = limpio.split('.');
  const enterosLimpios = enteros.replace(/^0+(?=\d)/, '');
  const decimalesLimpios = decimales.replace(/0+$/, '');
  return decimalesLimpios ? `${enterosLimpios}.${decimalesLimpios}` : enterosLimpios;
}

/** Cantidad positiva, hasta 12 enteros y 6 decimales. Viaja como texto, nunca como número. */
export const cantidadSchema = z
  .string({ error: 'Escribe la cantidad' })
  .transform(normalizarCantidad)
  .refine((valor) => valor !== '', 'Escribe la cantidad')
  .refine(
    (valor) => CANTIDAD.test(valor),
    `Cantidad no válida: usa números, con hasta ${String(DECIMALES_CANTIDAD)} decimales`,
  )
  .refine((valor) => /[1-9]/.test(valor), 'La cantidad debe ser mayor que cero');

/** Error de una cantidad en esa unidad, o null si está bien. */
export function validarCantidadEnUnidad(cantidad: string, unidad: Unidad): string | null {
  if (unidad === 'unidad' && cantidad.includes('.')) return 'Las unidades van enteras';
  return null;
}

// Aritmética exacta con enteros grandes: la cantidad se lleva a una escala fija
// de 12 decimales, que alcanza para pasar de 6 decimales a una unidad 1000 veces mayor.
const ESCALA = 12;

function aEntero(cantidad: string): bigint {
  const [enteros = '0', decimales = ''] = cantidad.split('.');
  return BigInt(enteros + decimales.padEnd(ESCALA, '0'));
}

function aTexto(valor: bigint): string {
  const texto = valor.toString().padStart(ESCALA + 1, '0');
  const enteros = texto.slice(0, -ESCALA);
  const decimales = texto.slice(-ESCALA).replace(/0+$/, '');
  return decimales ? `${enteros}.${decimales}` : enteros;
}

/** Convierte una cantidad entre unidades del mismo tipo, sin redondear. */
export function convertir(cantidad: string, de: Unidad, a: Unidad): string {
  if (!compatibles(de, a)) throw new Error(`No se puede convertir ${de} a ${a}`);
  const normalizada = normalizarCantidad(cantidad);
  if (!/^\d+(\.\d+)?$/.test(normalizada)) throw new Error(`Cantidad no válida: ${cantidad}`);
  const enMenor = aEntero(normalizada) * DEFINICION[de].factor;
  const divisor = DEFINICION[a].factor;
  if (enMenor % divisor !== 0n) throw new Error('La conversión necesita más decimales');
  return aTexto(enMenor / divisor);
}

/** Cantidad para mostrar, con separador de miles: "20000.5" → "20,000.5". */
export function formatearCantidad(cantidad: string): string {
  const [enteros = '0', decimales] = cantidad.split('.');
  const conMiles = enteros.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimales ? `${conMiles}.${decimales}` : conMiles;
}
