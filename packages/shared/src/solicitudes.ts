import { z } from 'zod';
import { formatearMonto } from './montos.js';
import { diaEnLima, sumarDias, type Proforma } from './proformas.js';

/**
 * Ventas rápidas y seguimiento (etapa 3a). Una solicitud es lo que pide un cliente (por
 * WhatsApp, teléfono o en persona). Se registra con el cliente y el mensaje; mientras está
 * abierta siempre tiene una próxima acción con fecha. Ver docs/decisiones/0015-solicitudes-y-seguimiento.md.
 */

export const SOLICITUDES_POR_PAGINA = 20;
export const LARGO_MENSAJE_SOLICITUD = 1000;
export const LARGO_PROXIMA_ACCION = 120;
export const LARGO_MOTIVO_CIERRE = 300;
/** Hasta cuántos días adelante se puede programar la próxima acción. */
export const MAXIMO_DIAS_PROXIMA_ACCION = 365;

export const ESTADOS_SOLICITUD = ['por_cotizar', 'enviada', 'ganada', 'perdida'] as const;
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];

export const ETIQUETAS_ESTADOS_SOLICITUD: Readonly<Record<EstadoSolicitud, string>> = {
  por_cotizar: 'Por cotizar',
  enviada: 'Proforma enviada',
  ganada: 'Ganada',
  perdida: 'Perdida',
};

/** Abiertas: siempre con próxima acción y fecha (también lo exige la base). */
export const ESTADOS_SOLICITUD_ABIERTOS: readonly EstadoSolicitud[] = ['por_cotizar', 'enviada'];

/** Acción y plazo que se proponen si la persona no escribe otros. */
export const ACCION_INICIAL = 'Cotizar';
export const ACCION_TRAS_ENVIAR = 'Preguntar si acepta la proforma';
export const DIAS_TRAS_ENVIAR = 2;

/** Pestañas de la bandeja. "Por seguir": abiertas con acción para hoy o atrasada. */
export const VISTAS_BANDEJA = [
  'por_seguir',
  'por_cotizar',
  'enviadas',
  'ganadas',
  'perdidas',
] as const;
export type VistaBandeja = (typeof VISTAS_BANDEJA)[number];

export const ETIQUETAS_VISTAS_BANDEJA: Readonly<Record<VistaBandeja, string>> = {
  por_seguir: 'Por seguir hoy',
  por_cotizar: 'Por cotizar',
  enviadas: 'Enviadas',
  ganadas: 'Ganadas',
  perdidas: 'Perdidas',
};

/** Próxima acción de una solicitud abierta respecto de hoy (AAAA-MM-DD en Lima). */
export type Urgencia = 'atrasada' | 'hoy' | 'proxima';

export function urgencia(proximaFecha: string, hoy: string): Urgencia {
  if (proximaFecha < hoy) return 'atrasada';
  return proximaFecha === hoy ? 'hoy' : 'proxima';
}

const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** Fecha válida y entre hoy y un año adelante (en Lima). */
const proximaFechaSchema = z
  .string({ error: 'Elige la fecha de la próxima acción' })
  .regex(DIA, 'Elige la fecha de la próxima acción')
  .refine((valor) => !Number.isNaN(new Date(`${valor}T00:00:00Z`).getTime()), 'Fecha no válida')
  .refine(
    (valor) => valor >= diaEnLima(new Date()),
    'La próxima acción no puede quedar en una fecha pasada',
  )
  .refine(
    (valor) => valor <= sumarDias(diaEnLima(new Date()), MAXIMO_DIAS_PROXIMA_ACCION),
    'Elige una fecha dentro del próximo año',
  );

const proximaAccionSchema = z
  .string({ error: 'Escribe la próxima acción' })
  .trim()
  .min(2, 'Escribe la próxima acción')
  .max(LARGO_PROXIMA_ACCION, 'La próxima acción es demasiado larga');

const vacioANulo = (valor: unknown) =>
  valor === '' || (typeof valor === 'string' && valor.trim() === '') ? undefined : valor;

/**
 * Registrar una solicitud: bastan el cliente y el mensaje. Si no se indica, la próxima acción
 * es "Cotizar" para hoy. `idSolicitud` evita duplicarla si se envía dos veces.
 */
export const datosSolicitudSchema = z.object({
  clienteId: z.uuid('Elige un cliente'),
  mensaje: z
    .string({ error: 'Escribe lo que pidió el cliente' })
    .trim()
    .min(2, 'Escribe lo que pidió el cliente')
    .max(LARGO_MENSAJE_SOLICITUD, 'El mensaje es demasiado largo'),
  proximaAccion: z.preprocess(vacioANulo, proximaAccionSchema.optional()),
  proximaFecha: z.preprocess(vacioANulo, proximaFechaSchema.optional()),
  /** Solo quien ve las solicitudes de todos puede registrarla a nombre de otro vendedor. */
  vendedorId: z.preprocess(vacioANulo, z.uuid('Vendedor no válido').optional()),
  idSolicitud: z.uuid(),
});
export type DatosSolicitud = z.output<typeof datosSolicitudSchema>;

/** Reprogramar: siempre con acción y fecha, para que ninguna abierta quede sin fecha. */
export const seguimientoSolicitudSchema = z.object({
  proximaAccion: proximaAccionSchema,
  proximaFecha: proximaFechaSchema,
});
export type SeguimientoSolicitud = z.output<typeof seguimientoSolicitudSchema>;

/** Vincula la proforma enviada al cliente. Acción y fecha se proponen si no se escriben. */
export const proformaSolicitudSchema = z.object({
  proformaId: z.uuid('Elige la proforma'),
  proximaAccion: z.preprocess(vacioANulo, proximaAccionSchema.optional()),
  proximaFecha: z.preprocess(vacioANulo, proximaFechaSchema.optional()),
});
export type ProformaSolicitud = z.output<typeof proformaSolicitudSchema>;

export const ganarSolicitudSchema = z.object({
  nota: z.preprocess(
    vacioANulo,
    z.string().trim().max(LARGO_MOTIVO_CIERRE, 'La nota es demasiado larga').optional(),
  ),
});

export const perderSolicitudSchema = z.object({
  motivo: z
    .string({ error: 'Escribe por qué se perdió' })
    .trim()
    .min(3, 'Escribe por qué se perdió')
    .max(LARGO_MOTIVO_CIERRE, 'El motivo es demasiado largo'),
});

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const solicitudSchema = z.object({
  id: z.uuid(),
  estado: z.enum(ESTADOS_SOLICITUD),
  cliente: z.object({
    id: z.uuid(),
    nombre: z.string(),
    numeroDocumento: z.string(),
    telefono: z.string().nullable(),
  }),
  vendedor: personaSchema,
  mensaje: z.string(),
  proximaAccion: z.string().nullable(),
  proximaFecha: z.string().nullable(),
  /** Solo en las abiertas. */
  urgencia: z.enum(['atrasada', 'hoy', 'proxima']).nullable(),
  proforma: z
    .object({
      id: z.uuid(),
      numero: z.string(),
      estado: z.string(),
      total: z.string(),
      moneda: z.string(),
    })
    .nullable(),
  cierre: z
    .object({ por: personaSchema, en: z.iso.datetime(), motivo: z.string().nullable() })
    .nullable(),
  creadaPor: personaSchema,
  creadaEn: z.iso.datetime(),
  actualizadoEn: z.iso.datetime(),
});
export type Solicitud = z.infer<typeof solicitudSchema>;

export const filtroSolicitudesSchema = z.object({
  vista: z.enum(VISTAS_BANDEJA).default('por_seguir'),
  busqueda: z.preprocess(vacioANulo, z.string().trim().max(100).optional()),
  /** Solo para quien ve las de todos; los demás siempre ven las suyas. */
  vendedorId: z.preprocess(vacioANulo, z.uuid().optional()),
  pagina: z.coerce.number().int().min(1).max(100_000).default(1),
});
export type FiltroSolicitudes = z.output<typeof filtroSolicitudesSchema>;

export const respuestaSolicitudesSchema = z.object({
  elementos: z.array(solicitudSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
  /** Cuántas hay en cada pestaña, con el mismo vendedor y búsqueda. */
  conteos: z.record(z.enum(VISTAS_BANDEJA), z.number().int()),
  hoy: z.string(),
  /** Vendedores para el filtro; vacío si solo ve las suyas. */
  vendedores: z.array(personaSchema),
});
export type RespuestaSolicitudes = z.infer<typeof respuestaSolicitudesSchema>;

/** Stock disponible para vender (sin lotes vencidos ni lo reservado), por producto. */
export const consultaDisponibleSchema = z.object({
  productoIds: z.preprocess(
    (valor) => (typeof valor === 'string' ? valor.split(',').filter(Boolean) : valor),
    z.array(z.uuid()).min(1).max(1000),
  ),
});
export const respuestaDisponibleSchema = z.record(z.string(), z.string());
export type RespuestaDisponible = z.infer<typeof respuestaDisponibleSchema>;

/**
 * Mensaje para copiar y pegar en WhatsApp al enviar una proforma. No se envía solo: la
 * persona lo pega en su propio chat junto con el PDF.
 */
export function mensajeProforma(
  proforma: Pick<Proforma, 'numero' | 'moneda' | 'total' | 'fechaVencimiento' | 'cliente'> & {
    lineas: readonly unknown[];
  },
  vendedor: string,
  empresa: string,
): string {
  const [anio, mes, dia] = proforma.fechaVencimiento.split('-');
  const productos =
    proforma.lineas.length === 1 ? '1 producto' : `${String(proforma.lineas.length)} productos`;
  return [
    // Sin punto doble si el nombre ya termina en punto ("S.A.C.").
    `Hola, ${proforma.cliente.nombre.replace(/\.$/, '')}.`,
    `Le envío la proforma ${proforma.numero} de ${empresa}: ${productos}, total ${formatearMonto(proforma.total, proforma.moneda)} (IGV incluido).`,
    `Vigente hasta el ${String(dia)}/${String(mes)}/${String(anio)}.`,
    '¿Le confirmo el pedido?',
    vendedor,
  ].join('\n');
}
