import { z } from 'zod';
import { compararCantidades, restarCantidades, sumarCantidades } from './inventario.js';
import { despachoResumenSchema } from './despachos.js';
import { MONEDAS } from './montos.js';
import { anulacionProformaSchema } from './proformas.js';
import { UNIDADES } from './unidades.js';

/**
 * Pedidos (paso 5a): una proforma emitida que el cliente aceptó. Al aprobarlo, reserva su
 * stock en un almacén; al anularlo, la reserva se libera. Ver docs/decisiones/0014.
 */

export const PEDIDOS_POR_PAGINA = 20;
export const NUMERO_PEDIDO_MAXIMO = 99_999_999;

/** "PE-00000001". */
export function numeroPedido(correlativo: number): string {
  return `PE-${String(correlativo).padStart(8, '0')}`;
}

export const ESTADOS_PEDIDO = ['por_aprobar', 'aprobado', 'despachado', 'anulado'] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];
export const ETIQUETAS_ESTADOS_PEDIDO: Readonly<Record<EstadoPedido, string>> = {
  por_aprobar: 'Por aprobar',
  aprobado: 'Aprobado',
  despachado: 'Despachado',
  anulado: 'Anulado',
};

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const datosPedidoSchema = z.object({
  proformaId: z.uuid('Elige la proforma'),
  /** Almacén del que saldrá: ahí se reserva el stock. */
  almacenId: z.uuid('Elige el almacén'),
  idSolicitud: z.uuid(),
  nota: z.preprocess(
    (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : valor),
    z.string().trim().max(300, 'La nota puede tener hasta 300 caracteres').nullable().default(null),
  ),
});
export type DatosPedido = z.infer<typeof datosPedidoSchema>;

/** Anular un pedido pide motivo, igual que una proforma. */
export const anulacionPedidoSchema = anulacionProformaSchema;

// Reserva de stock -----------------------------------------------------------------

/** Suma las cantidades por producto: una proforma puede repetir un producto. */
export function sumarPorProducto(
  lineas: readonly { productoId: string; cantidad: string }[],
): Map<string, string> {
  const suma = new Map<string, string>();
  for (const linea of lineas) {
    suma.set(linea.productoId, sumarCantidades(suma.get(linea.productoId) ?? '0', linea.cantidad));
  }
  return suma;
}

/**
 * Lo que se puede reservar: el stock no vencido del almacén menos lo que ya reservan otros
 * pedidos aprobados. Nunca menos de cero (un lote reservado pudo vencer después).
 */
export function disponibleParaReservar(stockVigente: string, reservado: string): string {
  const disponible = restarCantidades(stockVigente, reservado);
  return compararCantidades(disponible, '0') < 0 ? '0' : disponible;
}

// Respuestas ---------------------------------------------------------------------

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const lineaPedidoSchema = z.object({
  productoId: z.uuid(),
  /** Copia de la línea de la proforma. */
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
  cantidad: z.string(),
  precio: z.string(),
  /** Copia del descuento de la proforma: porcentaje y monto. */
  descuento: z.string(),
  descuentoMonto: z.string(),
  /** cantidad × precio − descuento. */
  importe: z.string(),
  /**
   * Solo por aprobar: cuánto hay para reservar de ese producto en el almacén (sin contar
   * este pedido). Null en los demás estados.
   */
  disponible: z.string().nullable(),
  /**
   * De esa línea: lo que está en despachos preparados (todavía en el almacén), lo que ya salió
   * y lo que falta que salga (sigue reservado; incluye lo preparado).
   */
  preparado: z.string(),
  despachado: z.string(),
  pendiente: z.string(),
});
export type LineaPedido = z.infer<typeof lineaPedidoSchema>;

export const pedidoSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  estado: z.enum(ESTADOS_PEDIDO),
  proforma: z.object({ id: z.uuid(), numero: z.string() }),
  cliente: z.object({
    id: z.uuid(),
    tipoDocumento: z.string(),
    numeroDocumento: z.string(),
    nombre: z.string(),
    direccion: z.string().nullable(),
  }),
  vendedor: personaSchema,
  almacen: personaSchema,
  moneda: z.enum(MONEDAS),
  tipoCambio: z.string().nullable(),
  tasaIgv: z.string(),
  lineas: z.array(lineaPedidoSchema),
  gravado: z.string(),
  igv: z.string(),
  total: z.string(),
  nota: z.string().nullable(),
  creadoPor: personaSchema,
  creadoEn: z.iso.datetime(),
  aprobacion: z.object({ por: personaSchema, en: z.iso.datetime() }).nullable(),
  anulacion: z.object({ por: personaSchema, en: z.iso.datetime(), motivo: z.string() }).nullable(),
  despachos: z.array(despachoResumenSchema),
});
export type Pedido = z.infer<typeof pedidoSchema>;

export const pedidoResumenSchema = pedidoSchema
  .pick({
    id: true,
    numero: true,
    estado: true,
    proforma: true,
    vendedor: true,
    almacen: true,
    moneda: true,
    total: true,
    creadoEn: true,
  })
  .extend({ cliente: z.object({ id: z.uuid(), nombre: z.string() }) });
export type PedidoResumen = z.infer<typeof pedidoResumenSchema>;

export const filtroPedidosSchema = z.object({
  /** Número de pedido o de proforma, o nombre o documento del cliente. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  estado: opcional(z.enum(ESTADOS_PEDIDO, { error: 'Estado no válido' })),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroPedidos = z.infer<typeof filtroPedidosSchema>;

export const respuestaPedidosSchema = z.object({
  elementos: z.array(pedidoResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaPedidos = z.infer<typeof respuestaPedidosSchema>;
