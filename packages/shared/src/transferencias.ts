import { z } from 'zod';
import { loteSchema } from './recepciones.js';
import { UNIDADES, cantidadSchema } from './unidades.js';

/**
 * Transferencias entre almacenes (paso 4d). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Mueven stock de lotes de un almacén a otro, sin cambiar el lote, su vencimiento ni el
 * costo promedio. Cada línea deja dos movimientos en el kardex: sale del origen y entra al
 * destino. No se editan ni se anulan: un error se corrige con otra transferencia de vuelta.
 */

export const DIGITOS_NUMERO_TRANSFERENCIA = 8;
export const NUMERO_TRANSFERENCIA_MAXIMO = 10 ** DIGITOS_NUMERO_TRANSFERENCIA - 1;
export const TRANSFERENCIAS_POR_PAGINA = 20;
export const MAXIMO_LINEAS_TRANSFERENCIA = 1000;
export const LARGO_NOTA_TRANSFERENCIA = 300;

/** Número completo: 7 → "TR-00000007". Correlativo por empresa. */
export function numeroTransferencia(correlativo: number): string {
  return `TR-${String(correlativo).padStart(DIGITOS_NUMERO_TRANSFERENCIA, '0')}`;
}

const diaSchema = z.iso.date({ error: 'Fecha no válida' });

export const lineaTransferenciaSchema = z.object({
  productoId: z.uuid('Elige el producto'),
  /** En la unidad del producto. */
  cantidad: cantidadSchema,
  /** Lote que se mueve; en el destino queda con el mismo código y vencimiento. */
  lote: loteSchema,
});
export type LineaTransferenciaDatos = z.output<typeof lineaTransferenciaSchema>;

export const datosTransferenciaSchema = z
  .object({
    origenId: z.uuid('Elige el almacén de origen'),
    destinoId: z.uuid('Elige el almacén de destino'),
    /** Lo genera la pantalla al abrir el formulario: repetir el envío no la duplica. */
    idSolicitud: z.uuid('Falta el identificador de la solicitud'),
    /** Opcional. */
    nota: z.preprocess(
      (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : (valor ?? null)),
      z
        .string()
        .trim()
        .max(
          LARGO_NOTA_TRANSFERENCIA,
          `La nota puede tener hasta ${String(LARGO_NOTA_TRANSFERENCIA)} caracteres`,
        )
        .nullable(),
    ),
    lineas: z
      .array(lineaTransferenciaSchema)
      .min(1, 'Agrega al menos un producto')
      .max(MAXIMO_LINEAS_TRANSFERENCIA, `Máximo ${String(MAXIMO_LINEAS_TRANSFERENCIA)} líneas`),
  })
  .refine((datos) => datos.origenId !== datos.destinoId, {
    path: ['destinoId'],
    error: 'El destino debe ser otro almacén',
  });
export type DatosTransferencia = z.output<typeof datosTransferenciaSchema>;

const almacenSchema = z.object({ id: z.uuid(), nombre: z.string() });
const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const lineaTransferenciaRespuestaSchema = z.object({
  productoId: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
  cantidad: z.string(),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
});
export type LineaTransferencia = z.infer<typeof lineaTransferenciaRespuestaSchema>;

export const transferenciaSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  origen: almacenSchema,
  destino: almacenSchema,
  fecha: diaSchema,
  nota: z.string().nullable(),
  lineas: z.array(lineaTransferenciaRespuestaSchema),
  creadoPor: personaSchema,
  creadoEn: z.iso.datetime(),
});
export type Transferencia = z.infer<typeof transferenciaSchema>;

export const transferenciaResumenSchema = transferenciaSchema
  .pick({
    id: true,
    numero: true,
    origen: true,
    destino: true,
    fecha: true,
    nota: true,
    creadoPor: true,
  })
  .extend({ productos: z.number().int() });
export type TransferenciaResumen = z.infer<typeof transferenciaResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroTransferenciasSchema = z.object({
  /** Número de transferencia o nota. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  /** De o hacia este almacén. */
  almacenId: opcional(z.uuid('Almacén no válido')),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroTransferencias = z.infer<typeof filtroTransferenciasSchema>;

export const respuestaTransferenciasSchema = z.object({
  elementos: z.array(transferenciaResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaTransferencias = z.infer<typeof respuestaTransferenciasSchema>;
