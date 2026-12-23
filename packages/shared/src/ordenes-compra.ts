import { z } from 'zod';
import { MONEDAS, precioSchema, tipoCambioSchema } from './montos.js';
import { UNIDADES, cantidadSchema } from './unidades.js';

/**
 * Órdenes de compra (paso 4b). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Lo que se pide al proveedor, antes de recibirlo. No mueve stock: eso lo hace la recepción.
 */

export const DIGITOS_NUMERO_ORDEN_COMPRA = 8;
export const NUMERO_ORDEN_COMPRA_MAXIMO = 10 ** DIGITOS_NUMERO_ORDEN_COMPRA - 1;
export const ORDENES_COMPRA_POR_PAGINA = 20;
export const MAXIMO_LINEAS_ORDEN_COMPRA = 1000;
export const LARGO_CONDICION_PAGO_ORDEN = 100;
export const LARGO_NOTAS_ORDEN = 1000;
export const LARGO_MOTIVO_ORDEN = 300;

/** Número completo: 27 → "OC-00000027". Correlativo por empresa. */
export function numeroOrdenCompra(correlativo: number): string {
  return `OC-${String(correlativo).padStart(DIGITOS_NUMERO_ORDEN_COMPRA, '0')}`;
}

/**
 * Borrador → Emitida → Recibida parcial → Recibida. Se anula desde Borrador o Emitida.
 * Los estados "recibida" los pone la recepción; anularla los revierte.
 */
export const ESTADOS_ORDEN_COMPRA = [
  'borrador',
  'emitida',
  'recibida_parcial',
  'recibida',
  'anulada',
] as const;
export type EstadoOrdenCompra = (typeof ESTADOS_ORDEN_COMPRA)[number];

export const ETIQUETAS_ESTADOS_ORDEN_COMPRA: Readonly<Record<EstadoOrdenCompra, string>> = {
  borrador: 'Borrador',
  emitida: 'Emitida',
  recibida_parcial: 'Recibida parcial',
  recibida: 'Recibida',
  anulada: 'Anulada',
};

/** Una emitida que se edita vuelve a borrador y hay que emitirla de nuevo. */
export const ESTADOS_EDITABLES_ORDEN_COMPRA: readonly EstadoOrdenCompra[] = ['borrador', 'emitida'];
/** Con algo recibido ya no se anula la orden: primero se anula la recepción.
 * Una orden que tuvo recepciones (aunque se anularan) ya no se edita. */
export const ESTADOS_ANULABLES_ORDEN_COMPRA: readonly EstadoOrdenCompra[] = ['borrador', 'emitida'];

const textoOpcional = (largo: number, mensaje: string) =>
  z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    z.string().trim().max(largo, mensaje).nullable(),
  );

const diaSchema = z.iso.date({ error: 'Fecha no válida' });

export const lineaOrdenCompraSchema = z.object({
  productoId: z.uuid('Elige un producto'),
  /** Unidad en que se compra: la del producto u otra del mismo tipo (kg para un producto en g). */
  unidad: z.enum(UNIDADES, { error: 'Elige la unidad' }),
  cantidad: cantidadSchema,
  /** Costo unitario sin IGV, por la unidad de compra. */
  precio: precioSchema,
});
export type LineaOrdenCompraDatos = z.infer<typeof lineaOrdenCompraSchema>;

/** Datos al crear o editar. Número, fecha y totales los pone la API. */
export const datosOrdenCompraSchema = z
  .object({
    proveedorId: z.uuid('Elige un proveedor'),
    /** Almacén donde se recibirá. */
    almacenId: z.uuid('Elige el almacén'),
    moneda: z.enum(MONEDAS, { error: 'Elige la moneda' }),
    /** Solo en dólares: soles por dólar, informativo. El costo usa el de la recepción. */
    tipoCambio: z.preprocess(
      (valor) => (valor === '' || valor === undefined ? null : valor),
      tipoCambioSchema.nullable(),
    ),
    /** Fecha en que se espera recibirla (opcional). */
    fechaEntrega: z.preprocess(
      (valor) => (valor === '' || valor === undefined ? null : valor),
      diaSchema.nullable(),
    ),
    condicionPago: textoOpcional(LARGO_CONDICION_PAGO_ORDEN, 'Condición de pago demasiado larga'),
    notas: textoOpcional(
      LARGO_NOTAS_ORDEN,
      `Las notas pueden tener hasta ${String(LARGO_NOTAS_ORDEN)} caracteres`,
    ),
    lineas: z
      .array(lineaOrdenCompraSchema)
      .min(1, 'Agrega al menos un producto')
      .max(MAXIMO_LINEAS_ORDEN_COMPRA, `Máximo ${String(MAXIMO_LINEAS_ORDEN_COMPRA)} líneas`),
  })
  .superRefine((datos, ctx) => {
    if (datos.moneda === 'USD' && datos.tipoCambio === null) {
      ctx.addIssue({ code: 'custom', path: ['tipoCambio'], message: 'Escribe el tipo de cambio' });
    }
  })
  .transform((datos) => ({
    ...datos,
    tipoCambio: datos.moneda === 'USD' ? datos.tipoCambio : null,
  }));
export type DatosOrdenCompra = z.output<typeof datosOrdenCompraSchema>;

export const emisionOrdenCompraSchema = z.object({
  actualizadoEn: z.iso.datetime({ error: 'Falta la versión de la orden' }),
});
export const anulacionOrdenCompraSchema = z.object({
  motivo: z
    .string({ error: 'Escribe el motivo' })
    .trim()
    .min(3, 'Escribe el motivo')
    .max(
      LARGO_MOTIVO_ORDEN,
      `El motivo puede tener hasta ${String(LARGO_MOTIVO_ORDEN)} caracteres`,
    ),
});

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const lineaOrdenCompraRespuestaSchema = z.object({
  id: z.uuid(),
  productoId: z.uuid(),
  /** Copia del producto al guardar. */
  codigo: z.string(),
  descripcion: z.string(),
  /** Unidad base del producto, para convertir al recibir. */
  unidadProducto: z.enum(UNIDADES),
  unidad: z.enum(UNIDADES),
  cantidad: z.string(),
  precio: z.string(),
  importe: z.string(),
  /** Lo recibido hasta ahora, en la unidad de compra (lo suma la recepción). */
  cantidadRecibida: z.string(),
});
export type LineaOrdenCompra = z.infer<typeof lineaOrdenCompraRespuestaSchema>;

export const ordenCompraSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  estado: z.enum(ESTADOS_ORDEN_COMPRA),
  /** Copia del proveedor al guardar. */
  proveedor: z.object({
    id: z.uuid(),
    tipoDocumento: z.string(),
    numeroDocumento: z.string(),
    nombre: z.string(),
  }),
  almacen: z.object({ id: z.uuid(), nombre: z.string() }),
  moneda: z.enum(MONEDAS),
  tipoCambio: z.string().nullable(),
  fecha: diaSchema,
  fechaEntrega: diaSchema.nullable(),
  condicionPago: z.string().nullable(),
  notas: z.string().nullable(),
  tasaIgv: z.string(),
  lineas: z.array(lineaOrdenCompraRespuestaSchema),
  gravado: z.string(),
  igv: z.string(),
  total: z.string(),
  creadaPor: personaSchema,
  emision: z.object({ por: personaSchema, en: z.iso.datetime() }).nullable(),
  anulacion: z.object({ por: personaSchema, en: z.iso.datetime(), motivo: z.string() }).nullable(),
  actualizadoEn: z.iso.datetime(),
});
export type OrdenCompra = z.infer<typeof ordenCompraSchema>;

export const ordenCompraResumenSchema = ordenCompraSchema
  .pick({
    id: true,
    numero: true,
    estado: true,
    moneda: true,
    fecha: true,
    fechaEntrega: true,
    total: true,
    almacen: true,
  })
  .extend({ proveedor: z.object({ id: z.uuid(), nombre: z.string() }) });
export type OrdenCompraResumen = z.infer<typeof ordenCompraResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroOrdenesCompraSchema = z.object({
  /** Número de orden, o nombre o documento del proveedor. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  estado: opcional(z.enum(ESTADOS_ORDEN_COMPRA, { error: 'Estado no válido' })),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroOrdenesCompra = z.infer<typeof filtroOrdenesCompraSchema>;

export const respuestaOrdenesCompraSchema = z.object({
  elementos: z.array(ordenCompraResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaOrdenesCompra = z.infer<typeof respuestaOrdenesCompraSchema>;

/** Lo que necesita la pantalla para una orden nueva. */
export const configuracionOrdenesCompraSchema = z.object({ tasaIgv: z.string() });
