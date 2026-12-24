import { z } from 'zod';
import { inicioDelDiaEnLima } from './auditoria.js';
import { loteSchema } from './recepciones.js';
import { UNIDADES } from './unidades.js';

/**
 * Kardex (paso 4f): los movimientos de un producto, del más reciente al más antiguo, con los
 * saldos que dejó cada uno. Ver docs/decisiones/0013-inventario-y-compras.md.
 */

export const MOVIMIENTOS_POR_PAGINA = 50;

export const TIPOS_MOVIMIENTO = [
  'ingreso_compra',
  'anulacion_compra',
  'inventario_inicial',
  'ajuste_entrada',
  'ajuste_salida',
  'merma',
  'transferencia_salida',
  'transferencia_entrada',
  'fraccionamiento_merma',
  'despacho_salida',
] as const;
export type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];

export const ETIQUETAS_TIPOS_MOVIMIENTO: Readonly<Record<TipoMovimiento, string>> = {
  ingreso_compra: 'Ingreso por compra',
  anulacion_compra: 'Anulación de recepción',
  inventario_inicial: 'Inventario inicial',
  ajuste_entrada: 'Ajuste de entrada',
  ajuste_salida: 'Ajuste de salida',
  merma: 'Merma',
  transferencia_salida: 'Transferencia (sale)',
  transferencia_entrada: 'Transferencia (entra)',
  fraccionamiento_merma: 'Merma de fraccionamiento',
  despacho_salida: 'Salida por despacho',
};

const diaSchema = z.iso.date({ error: 'Fecha no válida' });
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroKardexSchema = z
  .object({
    productoId: z.uuid('Elige un producto'),
    almacenId: opcional(z.uuid('Almacén no válido')),
    /** Código exacto del lote. */
    lote: opcional(loteSchema),
    tipo: opcional(z.enum(TIPOS_MOVIMIENTO, { error: 'Tipo no válido' })),
    desde: opcional(diaSchema),
    hasta: opcional(diaSchema),
    pagina: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, {
    error: 'La fecha inicial no puede ser posterior a la final',
    path: ['hasta'],
  });
export type FiltroKardex = z.infer<typeof filtroKardexSchema>;

/** Momentos que abarcan los días `desde` y `hasta` (incluidos) en Lima. */
export function periodoEnLima(desde?: string, hasta?: string): { gte?: Date; lt?: Date } {
  const unDia = 24 * 60 * 60 * 1000;
  return {
    ...(desde ? { gte: inicioDelDiaEnLima(desde) } : {}),
    ...(hasta ? { lt: new Date(inicioDelDiaEnLima(hasta).getTime() + unDia) } : {}),
  };
}

export const TIPOS_DOCUMENTO_MOVIMIENTO = [
  'recepcion',
  'ajuste',
  'transferencia',
  'fraccionamiento',
  'despacho',
] as const;

export const movimientoKardexSchema = z.object({
  id: z.uuid(),
  fecha: z.iso.datetime(),
  tipo: z.enum(TIPOS_MOVIMIENTO),
  almacen: z.object({ id: z.uuid(), nombre: z.string() }),
  lote: z.object({ codigo: z.string(), vencimiento: diaSchema.nullable() }),
  /** En la unidad del producto; positiva entra, negativa sale. */
  cantidad: z.string(),
  /** Saldo del lote en ese almacén, y del producto en toda la empresa, tras el movimiento. */
  saldoLote: z.string(),
  saldoProducto: z.string(),
  /** Soles. Null si no se pueden ver costos. */
  costoUnitario: z.string().nullable(),
  costoTotal: z.string().nullable(),
  costoPromedio: z.string().nullable(),
  /** Documento que lo originó. */
  documento: z.object({
    tipo: z.enum(TIPOS_DOCUMENTO_MOVIMIENTO),
    id: z.uuid(),
    numero: z.string(),
  }),
  usuario: z.string(),
  motivo: z.string().nullable(),
});
export type MovimientoKardex = z.infer<typeof movimientoKardexSchema>;

export const respuestaKardexSchema = z.object({
  producto: z.object({
    id: z.uuid(),
    codigo: z.string(),
    descripcion: z.string(),
    unidad: z.enum(UNIDADES),
  }),
  elementos: z.array(movimientoKardexSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaKardex = z.infer<typeof respuestaKardexSchema>;
