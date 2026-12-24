import { z } from 'zod';
import {
  MONEDAS,
  compararPorcentajes,
  descuentoSchema,
  importeConDescuento,
  mayorPorcentaje,
  precioSchema,
  sumarImportes,
  tasaIgvSchema,
  tipoCambioSchema,
  totales,
  type ImporteConDescuento,
  type Totales,
} from './montos.js';
import { UNIDADES, cantidadSchema } from './unidades.js';

/**
 * Proformas (paso 3). Ver docs/decisiones/0012-precios-y-cotizaciones.md.
 */

/** Serie de 4 letras o números, en mayúsculas (por ejemplo, PF01). */
export const LARGO_SERIE = 4;
export const DIGITOS_NUMERO_PROFORMA = 8;
export const NUMERO_PROFORMA_MAXIMO = 10 ** DIGITOS_NUMERO_PROFORMA - 1;
export const MAXIMO_DIAS_VIGENCIA = 365;
export const MAXIMO_CONDICIONES_PAGO = 20;
export const LARGO_CONDICION_PAGO = 100;
/** Texto corto debajo del nombre de la empresa en el PDF (a qué se dedica). */
export const LARGO_TEXTO_ENCABEZADO = 200;
/** Texto al pie del PDF: cuentas bancarias, observaciones, etc. */
export const LARGO_TEXTO_PIE = 1000;

/** Número completo de una proforma: "PF01", 27 → "PF01-00000027". */
export function numeroProforma(serie: string, numero: number): string {
  return `${serie}-${String(numero).padStart(DIGITOS_NUMERO_PROFORMA, '0')}`;
}

/** Valores con los que empieza cada empresa hasta que los cambie. */
export const CONFIGURACION_PROFORMAS_INICIAL = {
  serie: 'PF01',
  siguienteNumero: 1,
  tasaIgv: '18',
  diasVigencia: 0,
  condicionesPago: [] as string[],
  textoEncabezado: null as string | null,
  textoPie: null as string | null,
};

export const configuracionProformasSchema = z.object({
  serie: z.string(),
  /** Número que recibirá la próxima proforma de esta serie. */
  siguienteNumero: z.number().int(),
  /** Porcentaje, como texto ("18"). */
  tasaIgv: z.string(),
  diasVigencia: z.number().int(),
  condicionesPago: z.array(z.string()),
  textoEncabezado: z.string().nullable(),
  textoPie: z.string().nullable(),
});
export type ConfiguracionProformas = z.infer<typeof configuracionProformasSchema>;

const enteroSchema = (nombre: string, minimo: number, maximo: number) =>
  z.coerce
    .number({ error: `Escribe ${nombre}` })
    .int(`${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} debe ser un número entero`)
    .min(minimo, `Debe ser al menos ${String(minimo)}`)
    .max(maximo, `No puede pasar de ${String(maximo)}`);

/** Texto libre opcional: vacío queda sin texto. */
const textoOpcional = (largo: number, nombre: string) =>
  z.preprocess(
    (valor) =>
      valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
    z
      .string()
      .trim()
      .max(largo, `${nombre} puede tener hasta ${String(largo)} caracteres`)
      .nullable(),
  );

/** Lo que se puede cambiar en la configuración de proformas. */
export const cambioConfiguracionProformasSchema = z.object({
  serie: z
    .string({ error: 'Escribe la serie' })
    .trim()
    .toUpperCase()
    .regex(
      new RegExp(`^[A-Z0-9]{${String(LARGO_SERIE)}}$`),
      `La serie tiene ${String(LARGO_SERIE)} letras o números, por ejemplo PF01`,
    ),
  siguienteNumero: enteroSchema('el siguiente número', 1, NUMERO_PROFORMA_MAXIMO),
  tasaIgv: tasaIgvSchema,
  diasVigencia: enteroSchema('los días de vigencia', 0, MAXIMO_DIAS_VIGENCIA),
  condicionesPago: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Una condición de pago está vacía')
        .max(LARGO_CONDICION_PAGO, 'Condición de pago demasiado larga'),
    )
    .max(MAXIMO_CONDICIONES_PAGO, `Máximo ${String(MAXIMO_CONDICIONES_PAGO)} condiciones de pago`)
    .refine(
      (lista) => new Set(lista.map((c) => c.toLocaleLowerCase('es'))).size === lista.length,
      'Hay condiciones de pago repetidas',
    ),
  textoEncabezado: textoOpcional(LARGO_TEXTO_ENCABEZADO, 'El texto del encabezado'),
  textoPie: textoOpcional(LARGO_TEXTO_PIE, 'El texto del pie'),
});
export type CambioConfiguracionProformas = z.infer<typeof cambioConfiguracionProformasSchema>;

// Fechas ------------------------------------------------------------------------------

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;

/** Día de Lima (AAAA-MM-DD) de un momento. Perú no cambia de hora en el año. */
export function diaEnLima(momento: Date): string {
  return new Date(momento.getTime() - DESFASE_LIMA_MS).toISOString().slice(0, 10);
}

/** Suma días a un día AAAA-MM-DD. */
export function sumarDias(dia: string, dias: number): string {
  const fecha = new Date(`${dia}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

// Proformas ---------------------------------------------------------------------------

export const PROFORMAS_POR_PAGINA = 20;
/** Tope de seguridad. Una proforma normal tiene pocas líneas; con cientos sigue fluida. */
export const MAXIMO_LINEAS_PROFORMA = 1000;

/**
 * El vendedor emite su proforma sin aprobación previa: lo que se aprueba es el pedido,
 * cuando el cliente acepta o paga (se construye más adelante).
 */
export const ESTADOS_PROFORMA = [
  'borrador',
  'emitida',
  'enviada',
  'aceptada',
  'vencida',
  'anulada',
] as const;
export type EstadoProforma = (typeof ESTADOS_PROFORMA)[number];

export const ETIQUETAS_ESTADOS_PROFORMA: Readonly<Record<EstadoProforma, string>> = {
  borrador: 'Borrador',
  emitida: 'Emitida',
  enviada: 'Enviada',
  aceptada: 'Aceptada',
  vencida: 'Vencida',
  anulada: 'Anulada',
};

/** Estados en que la proforma ya se emitió: su precio cuenta como referencia del cliente. */
export const ESTADOS_CON_PRECIO_DE_REFERENCIA: readonly EstadoProforma[] = [
  'emitida',
  'enviada',
  'aceptada',
];

/**
 * Estados en que se puede editar. Un borrador sigue siendo borrador; una emitida vuelve
 * a borrador y hay que emitirla de nuevo.
 */
export const ESTADOS_EDITABLES: readonly EstadoProforma[] = ['borrador', 'emitida'];

/** Estados desde los que se puede anular. Una anulación no se deshace. */
export const ESTADOS_ANULABLES: readonly EstadoProforma[] = ESTADOS_PROFORMA.filter(
  (estado) => estado !== 'anulada',
);

export const LARGO_MOTIVO = 300;

const motivoSchema = z
  .string({ error: 'Escribe el motivo' })
  .trim()
  .min(3, 'Escribe el motivo')
  .max(LARGO_MOTIVO, `El motivo puede tener hasta ${String(LARGO_MOTIVO)} caracteres`);

/**
 * Al emitir se indica qué versión se vio (`actualizadoEn`): si la proforma cambió
 * mientras tanto, la API no la emite sin que se vuelva a ver.
 */
export const emisionProformaSchema = z.object({
  actualizadoEn: z.iso.datetime({ error: 'Falta la versión de la proforma' }),
});
export const anulacionProformaSchema = z.object({ motivo: motivoSchema });
/** Aprobar un descuento sobre el tope: también sobre la versión que se vio. */
export const aprobacionDescuentoSchema = emisionProformaSchema;

export type EstadoDescuento = Proforma['descuento']['estado'];

export const ETIQUETAS_ESTADOS_DESCUENTO: Readonly<Record<EstadoDescuento, string>> = {
  sin_descuento: 'Sin descuento',
  dentro_del_tope: 'Dentro del tope',
  por_aprobar: 'Descuento por aprobar',
  aprobado: 'Descuento aprobado',
};

/** Supera el tope si algún descuento es mayor (igual al tope no pide aprobación). */
export const superaTope = (maximo: string, tope: string) => compararPorcentajes(maximo, tope) > 0;

export function estadoDescuento(maximo: string, tope: string, aprobado: boolean): EstadoDescuento {
  if (!tieneDescuento(maximo)) return 'sin_descuento';
  if (!superaTope(maximo, tope)) return 'dentro_del_tope';
  return aprobado ? 'aprobado' : 'por_aprobar';
}

export interface CalculoProforma extends Totales {
  lineas: ImporteConDescuento[];
  /** Suma de los descuentos. */
  descuentos: string;
  /** Mayor porcentaje de descuento. */
  maximo: string;
}

/**
 * Importes de cada línea con su descuento, gravado (suma de valores de venta ya con
 * descuento), IGV sobre el gravado y total. La pantalla y la API usan este mismo cálculo.
 */
export function calcularProforma(
  lineas: readonly { cantidad: string; precio: string; descuento: string }[],
  tasaIgv: string,
): CalculoProforma {
  const calculadas = lineas.map((l) => importeConDescuento(l.cantidad, l.precio, l.descuento));
  return {
    lineas: calculadas,
    descuentos: sumarImportes(calculadas.map((l) => l.descuento)),
    maximo: mayorPorcentaje(lineas.map((l) => l.descuento)),
    ...totales(
      calculadas.map((l) => l.importe),
      tasaIgv,
    ),
  };
}

export const LARGO_MOTIVO_DESCUENTO = 200;

/** Hay descuento si el porcentaje no es cero. */
export const tieneDescuento = (porcentaje: string) => /[1-9]/.test(porcentaje);

export const lineaProformaSchema = z
  .object({
    productoId: z.uuid('Elige un producto'),
    /** En la unidad base del producto. */
    cantidad: cantidadSchema,
    /** Valor unitario sin IGV por la unidad base. */
    precio: precioSchema,
    /** Descuento de la línea en porcentaje (0 a 100). Vacío es 0. */
    descuento: z.preprocess(
      (valor) => (valor === undefined || valor === null || valor === '' ? '0' : valor),
      descuentoSchema,
    ),
    /** Obligatorio si hay descuento. */
    motivoDescuento: z.preprocess(
      (valor) =>
        valor === undefined || (typeof valor === 'string' && valor.trim() === '') ? null : valor,
      z
        .string()
        .trim()
        .max(
          LARGO_MOTIVO_DESCUENTO,
          `El motivo puede tener hasta ${String(LARGO_MOTIVO_DESCUENTO)} caracteres`,
        )
        .nullable(),
    ),
  })
  .superRefine((linea, ctx) => {
    if (tieneDescuento(linea.descuento) && (linea.motivoDescuento ?? '').length < 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['motivoDescuento'],
        message: 'Escribe el motivo del descuento',
      });
    }
  })
  .transform((linea) => ({
    ...linea,
    // Sin descuento no se guarda motivo.
    motivoDescuento: tieneDescuento(linea.descuento) ? linea.motivoDescuento : null,
  }));
export type LineaProformaDatos = z.output<typeof lineaProformaSchema>;

/** Datos de una proforma al crearla o editarla. Número, fecha y totales los pone la API. */
export const datosProformaSchema = z
  .object({
    clienteId: z.uuid('Elige un cliente'),
    moneda: z.enum(MONEDAS, { error: 'Elige la moneda' }),
    /** Solo en dólares: soles por dólar, como dato informativo. */
    tipoCambio: z.preprocess(
      (valor) => (valor === '' || valor === undefined ? null : valor),
      tipoCambioSchema.nullable(),
    ),
    diasVigencia: enteroSchema('los días de vigencia', 0, MAXIMO_DIAS_VIGENCIA),
    condicionPago: z.preprocess(
      (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : valor),
      z
        .string()
        .trim()
        .max(LARGO_CONDICION_PAGO, 'Condición de pago demasiado larga')
        .nullable()
        .default(null),
    ),
    lineas: z
      .array(lineaProformaSchema)
      .min(1, 'Agrega al menos un producto')
      .max(MAXIMO_LINEAS_PROFORMA, `Máximo ${String(MAXIMO_LINEAS_PROFORMA)} líneas`),
  })
  .superRefine((datos, ctx) => {
    if (datos.moneda === 'USD' && datos.tipoCambio === null) {
      ctx.addIssue({
        code: 'custom',
        path: ['tipoCambio'],
        message: 'Escribe el tipo de cambio',
      });
    }
  })
  .transform((datos) => ({
    ...datos,
    // En soles no se guarda tipo de cambio.
    tipoCambio: datos.moneda === 'USD' ? datos.tipoCambio : null,
  }));
export type DatosProforma = z.output<typeof datosProformaSchema>;

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });
const diaSchema = z.iso.date({ error: 'Fecha no válida' });

export const lineaProformaRespuestaSchema = z.object({
  productoId: z.uuid(),
  /** Copia de los datos del producto al guardar. */
  codigo: z.string(),
  descripcion: z.string(),
  unidad: z.enum(UNIDADES),
  cantidad: z.string(),
  precio: z.string(),
  /** Descuento en porcentaje ("0" si no hay). */
  descuento: z.string(),
  /** Monto descontado, con 2 decimales. */
  descuentoMonto: z.string(),
  /** Por qué, quién y cuándo lo puso. Vacíos si no hay descuento. */
  motivoDescuento: z.string().nullable(),
  descuentoPor: personaSchema.nullable(),
  descuentoEn: z.iso.datetime().nullable(),
  /** Valor de venta: cantidad × precio − descuento, con 2 decimales. */
  importe: z.string(),
});
export type LineaProforma = z.infer<typeof lineaProformaRespuestaSchema>;

export const proformaSchema = z.object({
  id: z.uuid(),
  numero: z.string(),
  estado: z.enum(ESTADOS_PROFORMA),
  /** Copia de los datos del cliente al guardar. */
  cliente: z.object({
    id: z.uuid(),
    tipoDocumento: z.string(),
    numeroDocumento: z.string(),
    nombre: z.string(),
    direccion: z.string().nullable(),
  }),
  vendedor: personaSchema,
  moneda: z.enum(MONEDAS),
  tipoCambio: z.string().nullable(),
  fechaEmision: diaSchema,
  diasVigencia: z.number().int(),
  fechaVencimiento: diaSchema,
  condicionPago: z.string().nullable(),
  tasaIgv: z.string(),
  lineas: z.array(lineaProformaRespuestaSchema),
  /** Suma de los descuentos de las líneas (ya restados del gravado). */
  descuentos: z.string(),
  gravado: z.string(),
  igv: z.string(),
  total: z.string(),
  /** Estado del descuento frente al tope de la empresa (decisión 0016). */
  descuento: z.object({
    /** Mayor descuento de sus líneas, en porcentaje. */
    maximo: z.string(),
    /** Tope de la empresa hoy: sobre él, hace falta aprobación antes de emitir. */
    tope: z.string(),
    estado: z.enum(['sin_descuento', 'dentro_del_tope', 'por_aprobar', 'aprobado']),
    aprobacion: z.object({ por: personaSchema, en: z.iso.datetime() }).nullable(),
  }),
  /** Quién la emitió y cuándo. Se borra al editarla (vuelve a borrador). */
  emision: z.object({ por: personaSchema, en: z.iso.datetime() }).nullable(),
  anulacion: z.object({ por: personaSchema, en: z.iso.datetime(), motivo: z.string() }).nullable(),
  actualizadoEn: z.iso.datetime(),
});
export type Proforma = z.infer<typeof proformaSchema>;

export const proformaResumenSchema = proformaSchema
  .pick({
    id: true,
    numero: true,
    estado: true,
    vendedor: true,
    moneda: true,
    fechaEmision: true,
    fechaVencimiento: true,
    total: true,
  })
  .extend({ cliente: z.object({ id: z.uuid(), nombre: z.string() }) });
export type ProformaResumen = z.infer<typeof proformaResumenSchema>;

const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

/** Filtros del listado de proformas (vienen en la URL). Las fechas son días de Lima. */
export const filtroProformasSchema = z
  .object({
    /** Número de proforma, o nombre o documento del cliente. */
    busqueda: opcional(z.string().trim().max(100, 'Búsqueda demasiado larga')),
    estado: opcional(z.enum(ESTADOS_PROFORMA, { error: 'Estado no válido' })),
    vendedorId: opcional(z.uuid('Vendedor no válido')),
    desde: opcional(diaSchema),
    hasta: opcional(diaSchema),
    pagina: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, {
    error: 'La fecha inicial no puede ser posterior a la final',
    path: ['hasta'],
  });
export type FiltroProformas = z.infer<typeof filtroProformasSchema>;

export const respuestaProformasSchema = z.object({
  elementos: z.array(proformaResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
  /** Quienes tienen proformas en la empresa, para el filtro "Vendedor". */
  vendedores: z.array(personaSchema),
});
export type RespuestaProformas = z.infer<typeof respuestaProformasSchema>;

// Precio sugerido ---------------------------------------------------------------------

export const consultaPrecioSugeridoSchema = z.object({
  clienteId: z.uuid('Cliente no válido'),
  productoId: z.uuid('Producto no válido'),
  moneda: z.enum(MONEDAS, { error: 'Moneda no válida' }),
});

/**
 * Precio que se propone al agregar un producto: el de la última proforma emitida a ese
 * cliente, en la misma moneda; si no hay, el precio de lista en esa moneda; si no, nada.
 */
export const precioSugeridoSchema = z.discriminatedUnion('origen', [
  z.object({
    origen: z.literal('ultima_proforma'),
    precio: z.string(),
    numero: z.string(),
    fechaEmision: diaSchema,
  }),
  z.object({ origen: z.literal('lista'), precio: z.string() }),
  z.object({ origen: z.literal('ninguno') }),
]);
export type PrecioSugerido = z.infer<typeof precioSugeridoSchema>;
