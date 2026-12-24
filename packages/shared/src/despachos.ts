import { z } from 'zod';
import { estaVencido } from './ajustes.js';
import { compararCantidades, restarCantidades } from './inventario.js';
import { cantidadSchema, UNIDADES } from './unidades.js';

/**
 * Despacho (paso 5b): sale del almacén lo que reservó un pedido aprobado, por lotes. Se
 * propone primero el lote que vence antes; la persona puede cambiarlo. Puede ser parcial: lo
 * que falta sigue reservado. Ver docs/decisiones/0014-pedidos-y-facturacion.md.
 */

export const NUMERO_DESPACHO_MAXIMO = 99_999_999;
export const MAXIMO_LINEAS_DESPACHO = 1000;

/** "DE-00000001". */
export function numeroDespacho(correlativo: number): string {
  return `DE-${String(correlativo).padStart(8, '0')}`;
}

const diaSchema = z.iso.date({ error: 'Fecha no válida' });

export const lineaDespachoSchema = z.object({
  productoId: z.uuid('Producto no válido'),
  loteId: z.uuid('Elige el lote'),
  /** En la unidad del producto (la del pedido). */
  cantidad: cantidadSchema,
});
export type LineaDespachoDatos = z.infer<typeof lineaDespachoSchema>;

export const datosDespachoSchema = z.object({
  pedidoId: z.uuid('Elige el pedido'),
  /** Lo genera la pantalla al abrirla: repetir el envío no duplica el despacho. */
  idSolicitud: z.uuid('Falta el identificador de la solicitud'),
  nota: z.preprocess(
    (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : valor),
    z.string().trim().max(300, 'La nota puede tener hasta 300 caracteres').nullable().default(null),
  ),
  lineas: z
    .array(lineaDespachoSchema)
    .min(1, 'Indica qué sale y de qué lote')
    .max(MAXIMO_LINEAS_DESPACHO, `Hasta ${String(MAXIMO_LINEAS_DESPACHO)} líneas por despacho`),
});
export type DatosDespacho = z.infer<typeof datosDespachoSchema>;

// Propuesta de lotes ---------------------------------------------------------------

export interface LoteParaPropuesta {
  loteId: string;
  lote: string;
  vencimiento: string | null;
  cantidad: string;
  ingresadoEn: string;
}

/**
 * Orden de salida del despacho: primero el que vence antes; los lotes sin vencimiento al
 * final; con el mismo vencimiento, el que ingresó antes y luego por código.
 */
export function ordenarPorVencimiento<T extends LoteParaPropuesta>(lotes: readonly T[]): T[] {
  const clave = (v: string | null) => v ?? '9999-12-31';
  return [...lotes].sort(
    (a, b) =>
      clave(a.vencimiento).localeCompare(clave(b.vencimiento)) ||
      a.ingresadoEn.localeCompare(b.ingresadoEn) ||
      a.lote.localeCompare(b.lote),
  );
}

/**
 * Propone de qué lotes sacar `cantidad`, el que vence antes primero. Nunca propone un lote
 * vencido: por despacho no sale (solo por ajuste). `faltante` es lo que no alcanzó.
 */
export function proponerPorVencimiento(
  lotes: readonly LoteParaPropuesta[],
  cantidad: string,
  hoy: string,
): { lineas: { loteId: string; cantidad: string }[]; faltante: string } {
  let falta = cantidad;
  const lineas: { loteId: string; cantidad: string }[] = [];
  for (const lote of ordenarPorVencimiento(lotes)) {
    if (compararCantidades(falta, '0') <= 0) break;
    if (estaVencido(lote.vencimiento, hoy) || compararCantidades(lote.cantidad, '0') <= 0) {
      continue;
    }
    const sale = compararCantidades(lote.cantidad, falta) < 0 ? lote.cantidad : falta;
    lineas.push({ loteId: lote.loteId, cantidad: sale });
    falta = restarCantidades(falta, sale);
  }
  return { lineas, faltante: falta };
}

// Respuestas ---------------------------------------------------------------------

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const loteParaDespachoSchema = z.object({
  loteId: z.uuid(),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** Stock del lote en el almacén, en la unidad del producto. */
  cantidad: z.string(),
  ingresadoEn: z.iso.datetime(),
  /** Vencido hoy (en Lima): se muestra, pero no se puede despachar. */
  vencido: z.boolean(),
});
export type LoteParaDespacho = z.infer<typeof loteParaDespachoSchema>;

export const productoParaDespachoSchema = z.object({
  productoId: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
  /** Lo que pide el pedido, lo que ya salió y lo que falta (sigue reservado). */
  pedido: z.string(),
  despachado: z.string(),
  pendiente: z.string(),
  /** Ordenados por vencimiento: el primero es el que se propone primero. */
  lotes: z.array(loteParaDespachoSchema),
  propuesta: z.array(z.object({ loteId: z.uuid(), cantidad: z.string() })),
  /** Lo pendiente que los lotes no vencidos no cubren. */
  faltante: z.string(),
});
export type ProductoParaDespacho = z.infer<typeof productoParaDespachoSchema>;

export const preparacionDespachoSchema = z.object({
  pedido: z.object({ id: z.uuid(), numero: z.string() }),
  almacen: personaSchema,
  cliente: z.string(),
  productos: z.array(productoParaDespachoSchema),
});
export type PreparacionDespacho = z.infer<typeof preparacionDespachoSchema>;

export const lineaDespachoRespuestaSchema = z.object({
  productoId: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  cantidad: z.string(),
});
export type LineaDespacho = z.infer<typeof lineaDespachoRespuestaSchema>;

export const despachoSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  pedido: z.object({ id: z.uuid(), numero: z.string() }),
  almacen: personaSchema,
  cliente: z.string(),
  nota: z.string().nullable(),
  creadoPor: personaSchema,
  creadoEn: z.iso.datetime(),
  lineas: z.array(lineaDespachoRespuestaSchema),
});
export type Despacho = z.infer<typeof despachoSchema>;

/** Resumen que se muestra en el pedido. */
export const despachoResumenSchema = despachoSchema.pick({
  id: true,
  numero: true,
  creadoPor: true,
  creadoEn: true,
});
export type DespachoResumen = z.infer<typeof despachoResumenSchema>;
