import { z } from 'zod';
import {
  compararCantidades,
  multiplicarCantidad,
  restarCantidades,
  sumarCantidades,
} from './inventario.js';
import { loteSchema } from './recepciones.js';
import { DECIMALES_CANTIDAD, UNIDADES, normalizarCantidad } from './unidades.js';

/**
 * Fraccionamiento (paso 4e). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Se arman envases de una presentación con el contenido de un lote (por ejemplo, 24 bolsas
 * de 1 kg de un saco de 25 kg). El stock sigue en el mismo lote y en la unidad del producto,
 * porque se vende por cantidad: solo sale la merma, al costo promedio. Se anota cuántos
 * envases se armaron. No se edita ni se anula: un error se corrige con un ajuste.
 */

export const DIGITOS_NUMERO_FRACCIONAMIENTO = 8;
export const NUMERO_FRACCIONAMIENTO_MAXIMO = 10 ** DIGITOS_NUMERO_FRACCIONAMIENTO - 1;
export const FRACCIONAMIENTOS_POR_PAGINA = 20;
export const MAXIMO_ENVASES = 1_000_000;
export const LARGO_NOTA_FRACCIONAMIENTO = 300;

/** Número completo: 7 → "FR-00000007". Correlativo por empresa. */
export function numeroFraccionamiento(correlativo: number): string {
  return `FR-${String(correlativo).padStart(DIGITOS_NUMERO_FRACCIONAMIENTO, '0')}`;
}

const CANTIDAD = new RegExp(`^\\d{1,12}(\\.\\d{1,${String(DECIMALES_CANTIDAD)}})?$`);
const diaSchema = z.iso.date({ error: 'Fecha no válida' });

export const datosFraccionamientoSchema = z.object({
  almacenId: z.uuid('Elige el almacén'),
  productoId: z.uuid('Elige el producto'),
  lote: loteSchema,
  /** Presentación del producto con la que se arman los envases. */
  presentacionId: z.uuid('Elige la presentación'),
  envases: z.coerce
    .number({ error: 'Escribe cuántos envases se armaron' })
    .int('Los envases van sin decimales')
    .min(1, 'Arma al menos un envase')
    .max(MAXIMO_ENVASES, `Máximo ${MAXIMO_ENVASES.toLocaleString('es-PE')} envases`),
  /** En la unidad del producto. Vacío: sin merma. */
  merma: z.preprocess(
    (valor) => (valor === '' || valor === undefined || valor === null ? '0' : valor),
    z
      .string({ error: 'Escribe la merma' })
      .transform(normalizarCantidad)
      .refine(
        (valor) => CANTIDAD.test(valor),
        `Merma no válida: usa números, con hasta ${String(DECIMALES_CANTIDAD)} decimales`,
      ),
  ),
  /** Lo genera la pantalla al abrir el formulario: repetir el envío no lo duplica. */
  idSolicitud: z.uuid('Falta el identificador de la solicitud'),
  nota: z.preprocess(
    (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : (valor ?? null)),
    z
      .string()
      .trim()
      .max(
        LARGO_NOTA_FRACCIONAMIENTO,
        `La nota puede tener hasta ${String(LARGO_NOTA_FRACCIONAMIENTO)} caracteres`,
      )
      .nullable(),
  ),
});
export type DatosFraccionamiento = z.output<typeof datosFraccionamientoSchema>;

/**
 * Cuentas del fraccionamiento, en la unidad del producto (ejemplo aprobado 5): de un lote con
 * 25 kg, 24 envases de 1 kg y 0.8 kg de merma dejan 24.2 kg en el lote (24 en envases y 0.2 a
 * granel). `alcanza` es falso si envases y merma suman más que el stock del lote.
 */
export function cuentasFraccionamiento(datos: {
  stock: string;
  /** Contenido de un envase, en la unidad del producto. */
  contenido: string;
  envases: number;
  merma: string;
}): { enEnvases: string; usado: string; queda: string; aGranel: string; alcanza: boolean } {
  const enEnvases = multiplicarCantidad(datos.contenido, datos.envases);
  const usado = sumarCantidades(enEnvases, datos.merma);
  return {
    enEnvases,
    usado,
    queda: restarCantidades(datos.stock, datos.merma),
    aGranel: restarCantidades(datos.stock, usado),
    alcanza: compararCantidades(usado, datos.stock) <= 0,
  };
}

const almacenSchema = z.object({ id: z.uuid(), nombre: z.string() });
const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const fraccionamientoSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  almacen: almacenSchema,
  fecha: diaSchema,
  producto: z.object({
    id: z.uuid(),
    codigo: z.string(),
    descripcion: z.string(),
    /** Unidad del producto: en ella van el stock, el contenido y la merma. */
    unidad: z.enum(UNIDADES),
  }),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** Copia de la presentación usada: "Bolsa 1 kg". */
  presentacion: z.string(),
  envases: z.number().int(),
  /** Contenido de un envase y de todos, en la unidad del producto. */
  contenido: z.string(),
  enEnvases: z.string(),
  merma: z.string(),
  /** Stock del lote en el almacén antes y después. */
  stockAntes: z.string(),
  stockDespues: z.string(),
  /** Soles. Null si la persona no puede ver costos. */
  costoMerma: z.string().nullable(),
  nota: z.string().nullable(),
  creadoPor: personaSchema,
  creadoEn: z.iso.datetime(),
});
export type Fraccionamiento = z.infer<typeof fraccionamientoSchema>;

export const fraccionamientoResumenSchema = fraccionamientoSchema.pick({
  id: true,
  numero: true,
  almacen: true,
  fecha: true,
  producto: true,
  lote: true,
  presentacion: true,
  envases: true,
  merma: true,
  creadoPor: true,
});
export type FraccionamientoResumen = z.infer<typeof fraccionamientoResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroFraccionamientosSchema = z.object({
  /** Número, código o nombre del producto, o lote. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroFraccionamientos = z.infer<typeof filtroFraccionamientosSchema>;

export const respuestaFraccionamientosSchema = z.object({
  elementos: z.array(fraccionamientoResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaFraccionamientos = z.infer<typeof respuestaFraccionamientosSchema>;
