import { z } from 'zod';
import { MONEDAS, tipoCambioSchema } from './montos.js';
import { ESTADOS_ORDEN_COMPRA } from './ordenes-compra.js';
import { UNIDADES, cantidadSchema } from './unidades.js';

/**
 * Recepción de compras (paso 4c). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Lo que llegó de una orden de compra emitida: suma stock por lote, actualiza el
 * costo promedio y deja movimientos en el kardex. No se borra: se anula.
 */

export const DIGITOS_NUMERO_RECEPCION = 8;
export const NUMERO_RECEPCION_MAXIMO = 10 ** DIGITOS_NUMERO_RECEPCION - 1;
export const RECEPCIONES_POR_PAGINA = 20;
export const MAXIMO_LINEAS_RECEPCION = 1000;
export const LARGO_LOTE = 40;
export const LARGO_DOCUMENTO_PROVEEDOR = 30;
export const LARGO_NOTAS_RECEPCION = 1000;
export const LARGO_MOTIVO_RECEPCION = 300;

/** Número completo: 5 → "RC-00000005". Correlativo por empresa. */
export function numeroRecepcion(correlativo: number): string {
  return `RC-${String(correlativo).padStart(DIGITOS_NUMERO_RECEPCION, '0')}`;
}

export const ESTADOS_RECEPCION = ['registrada', 'anulada'] as const;
export type EstadoRecepcion = (typeof ESTADOS_RECEPCION)[number];
export const ETIQUETAS_ESTADOS_RECEPCION: Readonly<Record<EstadoRecepcion, string>> = {
  registrada: 'Registrada',
  anulada: 'Anulada',
};

/** Solo se reciben órdenes emitidas o con una parte ya recibida. */
export const ESTADOS_ORDEN_RECIBIBLES = ['emitida', 'recibida_parcial'] as const;

const textoOpcional = (largo: number, mensaje: string, mayusculas = false) =>
  z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    z
      .string()
      .trim()
      .max(largo, mensaje)
      .transform((texto) => (mayusculas ? texto.toUpperCase() : texto))
      .nullable(),
  );

const diaSchema = z.iso.date({ error: 'Fecha no válida' });

/** Código del lote como lo trae el proveedor, en mayúsculas. */
export const loteSchema = z
  .string({ error: 'Escribe el lote' })
  .trim()
  .min(1, 'Escribe el lote')
  .max(LARGO_LOTE, `El lote puede tener hasta ${String(LARGO_LOTE)} caracteres`)
  .transform((texto) => texto.toUpperCase());

export const lineaRecepcionSchema = z.object({
  /** Línea de la orden de compra que se recibe. Una línea puede llegar en varios lotes. */
  lineaOrdenId: z.uuid('Línea de la orden no válida'),
  /** En la unidad de compra de la orden. */
  cantidad: cantidadSchema,
  lote: loteSchema,
  vencimiento: z.preprocess(
    (valor) => (valor === '' || valor === undefined ? null : valor),
    diaSchema.nullable(),
  ),
});
export type LineaRecepcionDatos = z.infer<typeof lineaRecepcionSchema>;

export const datosRecepcionSchema = z
  .object({
    ordenId: z.uuid('Elige la orden de compra'),
    /** Lo genera la pantalla al abrir el formulario: repetir el envío no duplica la recepción. */
    idSolicitud: z.uuid('Falta el identificador de la solicitud'),
    factura: textoOpcional(LARGO_DOCUMENTO_PROVEEDOR, 'Factura demasiado larga', true),
    guia: textoOpcional(LARGO_DOCUMENTO_PROVEEDOR, 'Guía demasiado larga', true),
    /** Solo en dólares. Si no se envía, se usa el de la orden. */
    tipoCambio: z.preprocess(
      (valor) => (valor === '' || valor === undefined ? null : valor),
      tipoCambioSchema.nullable(),
    ),
    notas: textoOpcional(
      LARGO_NOTAS_RECEPCION,
      `Las notas pueden tener hasta ${String(LARGO_NOTAS_RECEPCION)} caracteres`,
    ),
    lineas: z
      .array(lineaRecepcionSchema)
      .min(1, 'Agrega al menos un producto recibido')
      .max(MAXIMO_LINEAS_RECEPCION, `Máximo ${String(MAXIMO_LINEAS_RECEPCION)} líneas`),
  })
  .superRefine((datos, ctx) => {
    if (datos.factura === null && datos.guia === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['factura'],
        message: 'Escribe la factura o la guía del proveedor',
      });
    }
  });
export type DatosRecepcion = z.output<typeof datosRecepcionSchema>;

export const anulacionRecepcionSchema = z.object({
  motivo: z
    .string({ error: 'Escribe el motivo' })
    .trim()
    .min(3, 'Escribe el motivo')
    .max(
      LARGO_MOTIVO_RECEPCION,
      `El motivo puede tener hasta ${String(LARGO_MOTIVO_RECEPCION)} caracteres`,
    ),
});

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const lineaRecepcionRespuestaSchema = z.object({
  productoId: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  /** Lo recibido, en la unidad de compra. */
  unidad: z.enum(UNIDADES),
  cantidad: z.string(),
  /** Lo mismo en la unidad del producto: lo que suma al stock. */
  unidadProducto: z.enum(UNIDADES),
  cantidadBase: z.string(),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** Costos: null si la persona no tiene permiso para verlos. */
  precio: z.string().nullable(),
  costoUnitario: z.string().nullable(),
  costoTotal: z.string().nullable(),
});
export type LineaRecepcion = z.infer<typeof lineaRecepcionRespuestaSchema>;

export const recepcionSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  estado: z.enum(ESTADOS_RECEPCION),
  orden: z.object({ id: z.uuid(), numero: z.string() }),
  proveedor: z.object({
    id: z.uuid(),
    tipoDocumento: z.string(),
    numeroDocumento: z.string(),
    nombre: z.string(),
  }),
  almacen: z.object({ id: z.uuid(), nombre: z.string() }),
  fecha: diaSchema,
  factura: z.string().nullable(),
  guia: z.string().nullable(),
  /** Moneda de la orden; el costo del stock siempre queda en soles. */
  moneda: z.enum(MONEDAS),
  tipoCambio: z.string().nullable(),
  notas: z.string().nullable(),
  lineas: z.array(lineaRecepcionRespuestaSchema),
  /** En soles. Null si la persona no puede ver costos. */
  costoTotal: z.string().nullable(),
  creadaPor: personaSchema,
  creadaEn: z.iso.datetime(),
  anulacion: z.object({ por: personaSchema, en: z.iso.datetime(), motivo: z.string() }).nullable(),
});
export type Recepcion = z.infer<typeof recepcionSchema>;

export const recepcionResumenSchema = recepcionSchema
  .pick({
    id: true,
    numero: true,
    estado: true,
    orden: true,
    almacen: true,
    fecha: true,
    factura: true,
    guia: true,
    costoTotal: true,
  })
  .extend({ proveedor: z.object({ id: z.uuid(), nombre: z.string() }) });
export type RecepcionResumen = z.infer<typeof recepcionResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroRecepcionesSchema = z.object({
  /** Número de recepción u orden, proveedor, factura o guía. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  estado: opcional(z.enum(ESTADOS_RECEPCION, { error: 'Estado no válido' })),
  /** Recepciones de una orden de compra. */
  ordenId: opcional(z.uuid('Orden no válida')),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroRecepciones = z.infer<typeof filtroRecepcionesSchema>;

export const respuestaRecepcionesSchema = z.object({
  elementos: z.array(recepcionResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaRecepciones = z.infer<typeof respuestaRecepcionesSchema>;

/** Orden de compra vista por quien recibe: sin precios. */
export const ordenPorRecibirSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  estado: z.enum(ESTADOS_ORDEN_COMPRA),
  proveedor: z.object({ id: z.uuid(), nombre: z.string() }),
  almacen: z.object({ id: z.uuid(), nombre: z.string() }),
  moneda: z.enum(MONEDAS),
  tipoCambio: z.string().nullable(),
  fecha: diaSchema,
  fechaEntrega: diaSchema.nullable(),
  lineas: z.array(
    z.object({
      id: z.uuid(),
      codigo: z.string(),
      descripcion: z.string(),
      unidad: z.enum(UNIDADES),
      unidadProducto: z.enum(UNIDADES),
      cantidad: z.string(),
      cantidadRecibida: z.string(),
    }),
  ),
});
export type OrdenPorRecibir = z.infer<typeof ordenPorRecibirSchema>;

export const filtroOrdenesPorRecibirSchema = z.object({
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroOrdenesPorRecibir = z.infer<typeof filtroOrdenesPorRecibirSchema>;

export const respuestaOrdenesPorRecibirSchema = z.object({
  elementos: z.array(ordenPorRecibirSchema.omit({ lineas: true, tipoCambio: true })),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaOrdenesPorRecibir = z.infer<typeof respuestaOrdenesPorRecibirSchema>;
