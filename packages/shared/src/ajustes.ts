import { z } from 'zod';
import { precioSchema } from './montos.js';
import { compararCantidades, restarCantidades } from './inventario.js';
import { loteSchema } from './recepciones.js';
import { UNIDADES, cantidadSchema } from './unidades.js';

/**
 * Ajustes de stock (paso 4d). Ver docs/decisiones/0013-inventario-y-compras.md.
 * Inventario inicial y entradas suman a un lote; salidas y merma restan de lotes
 * elegidos por la persona (el sistema propone primero en entrar, primero en salir).
 * Cada línea deja un movimiento en el kardex. No se editan ni se borran: un error
 * se corrige con otro ajuste.
 */

export const DIGITOS_NUMERO_AJUSTE = 8;
export const NUMERO_AJUSTE_MAXIMO = 10 ** DIGITOS_NUMERO_AJUSTE - 1;
export const AJUSTES_POR_PAGINA = 20;
export const MAXIMO_LINEAS_AJUSTE = 1000;
export const LARGO_MOTIVO_AJUSTE = 300;

/** Número completo: 7 → "AJ-00000007". Correlativo por empresa. */
export function numeroAjuste(correlativo: number): string {
  return `AJ-${String(correlativo).padStart(DIGITOS_NUMERO_AJUSTE, '0')}`;
}

export const TIPOS_AJUSTE = ['inventario_inicial', 'entrada', 'salida', 'merma'] as const;
export type TipoAjuste = (typeof TIPOS_AJUSTE)[number];
export const ETIQUETAS_TIPOS_AJUSTE: Readonly<Record<TipoAjuste, string>> = {
  inventario_inicial: 'Inventario inicial',
  entrada: 'Entrada',
  salida: 'Salida',
  merma: 'Merma',
};

/** Tipos que suman stock. Los demás restan. */
export const TIPOS_AJUSTE_ENTRADA = ['inventario_inicial', 'entrada'] as const;
export const esEntrada = (tipo: TipoAjuste): boolean =>
  (TIPOS_AJUSTE_ENTRADA as readonly string[]).includes(tipo);

const diaSchema = z.iso.date({ error: 'Fecha no válida' });
const vacioANulo = (valor: unknown) => (valor === '' || valor === undefined ? null : valor);

export const lineaAjusteSchema = z.object({
  productoId: z.uuid('Elige el producto'),
  /** En la unidad del producto. */
  cantidad: cantidadSchema,
  /** En una entrada, el lote que suma (se crea si no existe); en una salida, el que resta. */
  lote: loteSchema,
  /** Solo en entradas. */
  vencimiento: z.preprocess(vacioANulo, diaSchema.nullable()),
  /**
   * Solo en entradas: soles por unidad del producto. Vacío: entra al costo promedio actual.
   * Solo lo envía quien puede ver costos.
   */
  costoUnitario: z.preprocess(vacioANulo, precioSchema.nullable()),
});
export type LineaAjusteDatos = z.output<typeof lineaAjusteSchema>;

export const datosAjusteSchema = z
  .object({
    tipo: z.enum(TIPOS_AJUSTE, { error: 'Elige el tipo de ajuste' }),
    almacenId: z.uuid('Elige el almacén'),
    /** Lo genera la pantalla al abrir el formulario: repetir el envío no duplica el ajuste. */
    idSolicitud: z.uuid('Falta el identificador de la solicitud'),
    motivo: z
      .string({ error: 'Escribe el motivo' })
      .trim()
      .min(3, 'Escribe el motivo')
      .max(
        LARGO_MOTIVO_AJUSTE,
        `El motivo puede tener hasta ${String(LARGO_MOTIVO_AJUSTE)} caracteres`,
      ),
    lineas: z
      .array(lineaAjusteSchema)
      .min(1, 'Agrega al menos un producto')
      .max(MAXIMO_LINEAS_AJUSTE, `Máximo ${String(MAXIMO_LINEAS_AJUSTE)} líneas`),
  })
  .superRefine((datos, ctx) => {
    if (esEntrada(datos.tipo)) return;
    datos.lineas.forEach((linea, i) => {
      if (linea.vencimiento !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['lineas', i, 'vencimiento'],
          message: 'En una salida no se escribe el vencimiento',
        });
      }
      if (linea.costoUnitario !== null) {
        ctx.addIssue({
          code: 'custom',
          path: ['lineas', i, 'costoUnitario'],
          message: 'En una salida no se escribe el costo: sale al costo promedio',
        });
      }
    });
  });
export type DatosAjuste = z.output<typeof datosAjusteSchema>;

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const lineaAjusteRespuestaSchema = z.object({
  productoId: z.uuid(),
  codigo: z.string(),
  descripcion: z.string(),
  /** Unidad del producto. */
  unidad: z.enum(UNIDADES),
  /** Siempre positiva; el tipo del ajuste dice si entra o sale. */
  cantidad: z.string(),
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** Soles. Null si la persona no puede ver costos. */
  costoUnitario: z.string().nullable(),
  costoTotal: z.string().nullable(),
});
export type LineaAjuste = z.infer<typeof lineaAjusteRespuestaSchema>;

export const ajusteSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  tipo: z.enum(TIPOS_AJUSTE),
  almacen: z.object({ id: z.uuid(), nombre: z.string() }),
  fecha: diaSchema,
  motivo: z.string(),
  lineas: z.array(lineaAjusteRespuestaSchema),
  /** Soles. Null si la persona no puede ver costos. */
  costoTotal: z.string().nullable(),
  creadoPor: personaSchema,
  creadoEn: z.iso.datetime(),
});
export type Ajuste = z.infer<typeof ajusteSchema>;

export const ajusteResumenSchema = ajusteSchema
  .pick({
    id: true,
    numero: true,
    tipo: true,
    almacen: true,
    fecha: true,
    motivo: true,
    costoTotal: true,
    creadoPor: true,
  })
  .extend({ productos: z.number().int() });
export type AjusteResumen = z.infer<typeof ajusteResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

export const filtroAjustesSchema = z.object({
  /** Número de ajuste o motivo. */
  busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  tipo: opcional(z.enum(TIPOS_AJUSTE, { error: 'Tipo no válido' })),
  almacenId: opcional(z.uuid('Almacén no válido')),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroAjustes = z.infer<typeof filtroAjustesSchema>;

export const respuestaAjustesSchema = z.object({
  elementos: z.array(ajusteResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaAjustes = z.infer<typeof respuestaAjustesSchema>;

// Lotes con stock y propuesta de salida ------------------------------------------------

export const consultaLotesDisponiblesSchema = z.object({
  almacenId: z.uuid('Elige el almacén'),
  productoId: z.uuid('Elige el producto'),
});
export type ConsultaLotesDisponibles = z.infer<typeof consultaLotesDisponiblesSchema>;

export const loteDisponibleSchema = z.object({
  lote: z.string(),
  vencimiento: diaSchema.nullable(),
  /** En la unidad del producto. */
  cantidad: z.string(),
  /** Primer ingreso del lote a este almacén. */
  ingresadoEn: z.iso.datetime(),
});
export type LoteDisponible = z.infer<typeof loteDisponibleSchema>;

export const respuestaLotesDisponiblesSchema = z.object({
  unidad: z.enum(UNIDADES),
  /** Ordenados por ingreso: el primero es el que sale primero. */
  lotes: z.array(loteDisponibleSchema),
});
export type RespuestaLotesDisponibles = z.infer<typeof respuestaLotesDisponiblesSchema>;

/** Un lote vence al terminar el día de su vencimiento (`hoy` en Lima, AAAA-MM-DD). */
export function estaVencido(vencimiento: string | null, hoy: string): boolean {
  return vencimiento !== null && vencimiento < hoy;
}

/** Orden de salida: primero en entrar; con el mismo ingreso, por código de lote. */
export function ordenarPorIngreso<T extends Pick<LoteDisponible, 'lote' | 'ingresadoEn'>>(
  lotes: readonly T[],
): T[] {
  return [...lotes].sort(
    (a, b) => a.ingresadoEn.localeCompare(b.ingresadoEn) || a.lote.localeCompare(b.lote),
  );
}

/**
 * Propone de qué lotes sacar `cantidad`: primero en entrar, primero en salir, sin lotes
 * vencidos (esos solo salen si la persona los elige). `faltante` es lo que no alcanzó.
 * La persona puede cambiar la propuesta; la API revisa el stock de lo que se envíe.
 */
export function proponerLotes(
  lotes: readonly LoteDisponible[],
  cantidad: string,
  hoy: string,
): { lineas: { lote: string; cantidad: string }[]; faltante: string } {
  let falta = cantidad;
  const lineas: { lote: string; cantidad: string }[] = [];
  for (const lote of ordenarPorIngreso(lotes)) {
    if (compararCantidades(falta, '0') <= 0) break;
    if (estaVencido(lote.vencimiento, hoy) || compararCantidades(lote.cantidad, '0') <= 0) {
      continue;
    }
    const sale = compararCantidades(lote.cantidad, falta) < 0 ? lote.cantidad : falta;
    lineas.push({ lote: lote.lote, cantidad: sale });
    falta = restarCantidades(falta, sale);
  }
  return { lineas, faltante: falta };
}
