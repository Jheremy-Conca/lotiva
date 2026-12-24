import { z } from 'zod';
import { sumarDias } from './proformas.js';
import { UNIDADES } from './unidades.js';

/**
 * Consultas de inventario (paso 4f): stock por producto y almacén, y lotes por vencer.
 * Ver docs/decisiones/0013-inventario-y-compras.md.
 */

export const STOCK_POR_PAGINA = 50;
export const LOTES_POR_PAGINA = 50;
/** Un lote "por vencer" vence dentro de estos días (o antes). */
export const DIAS_POR_VENCER = 30;

const diaSchema = z.iso.date({ error: 'Fecha no válida' });
const almacenSchema = z.object({ id: z.uuid(), nombre: z.string() });
const productoSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
});

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());
const busquedaSchema = opcional(z.string().trim().max(100, 'Búsqueda demasiado larga'));
const paginaSchema = z.coerce.number().int().min(1).max(10_000).default(1);

// Stock por producto ---------------------------------------------------------------

export const filtroStockSchema = z.object({
  /** Código o nombre del producto. */
  busqueda: busquedaSchema,
  almacenId: opcional(z.uuid('Almacén no válido')),
  pagina: paginaSchema,
});
export type FiltroStock = z.infer<typeof filtroStockSchema>;

export const stockProductoSchema = z.object({
  producto: productoSchema,
  /** En la unidad del producto: del almacén filtrado, o de todos. */
  cantidad: z.string(),
  /** Detalle por almacén, solo los que tienen stock. */
  almacenes: z.array(almacenSchema.extend({ cantidad: z.string() })),
  /** Soles por unidad del producto y valor del stock. Null si no se pueden ver costos. */
  costoPromedio: z.string().nullable(),
  valor: z.string().nullable(),
});
export type StockProducto = z.infer<typeof stockProductoSchema>;

export const respuestaStockSchema = z.object({
  elementos: z.array(stockProductoSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaStock = z.infer<typeof respuestaStockSchema>;

// Lotes con stock y su vencimiento ---------------------------------------------------

export const FILTROS_VENCIMIENTO = ['vencidos', '30', '60', '90'] as const;
export type FiltroVencimiento = (typeof FILTROS_VENCIMIENTO)[number];
export const ETIQUETAS_FILTROS_VENCIMIENTO: Readonly<Record<FiltroVencimiento, string>> = {
  vencidos: 'Vencidos',
  '30': 'Vencen en 30 días',
  '60': 'Vencen en 60 días',
  '90': 'Vencen en 90 días',
};

export const filtroLotesSchema = z.object({
  /** Código o nombre del producto, o código del lote. */
  busqueda: busquedaSchema,
  almacenId: opcional(z.uuid('Almacén no válido')),
  vence: opcional(z.enum(FILTROS_VENCIMIENTO, { error: 'Filtro no válido' })),
  pagina: paginaSchema,
});
export type FiltroLotes = z.infer<typeof filtroLotesSchema>;

/**
 * Rango de vencimiento de un filtro, con `hoy` en Lima: "vencidos" es antes de hoy; "30" es
 * de hoy a 30 días después (sin los vencidos). Un lote vence al terminar su día.
 */
export function rangoVencimiento(
  filtro: FiltroVencimiento,
  hoy: string,
): { desde: string | null; hasta: string } {
  if (filtro === 'vencidos') return { desde: null, hasta: sumarDias(hoy, -1) };
  return { desde: hoy, hasta: sumarDias(hoy, Number(filtro)) };
}

export const ESTADOS_VENCIMIENTO = ['vencido', 'por_vencer', 'vigente', 'sin_vencimiento'] as const;
export type EstadoVencimiento = (typeof ESTADOS_VENCIMIENTO)[number];

/** Días que faltan para el vencimiento (negativo si ya venció; 0 si vence hoy). */
export function diasParaVencer(vencimiento: string, hoy: string): number {
  const dia = 24 * 60 * 60 * 1000;
  return Math.round(
    (Date.parse(`${vencimiento}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / dia,
  );
}

export function estadoVencimiento(vencimiento: string | null, hoy: string): EstadoVencimiento {
  if (vencimiento === null) return 'sin_vencimiento';
  const dias = diasParaVencer(vencimiento, hoy);
  return dias < 0 ? 'vencido' : dias <= DIAS_POR_VENCER ? 'por_vencer' : 'vigente';
}

export const loteStockSchema = z.object({
  producto: productoSchema,
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** Días para vencer, según el día de Lima en que se consultó. */
  dias: z.number().int().nullable(),
  estado: z.enum(ESTADOS_VENCIMIENTO),
  almacen: almacenSchema,
  cantidad: z.string(),
  ingresadoEn: z.iso.datetime(),
});
export type LoteStock = z.infer<typeof loteStockSchema>;

export const respuestaLotesSchema = z.object({
  elementos: z.array(loteStockSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaLotes = z.infer<typeof respuestaLotesSchema>;
