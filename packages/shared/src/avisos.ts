import { z } from 'zod';

/**
 * Avisos dentro de Lotiva (etapa 3b, decisión 0016). Se calculan cada vez a partir de las
 * solicitudes y proformas, así que nunca se repiten y desaparecen solos cuando se atiende lo
 * que los causó. Solo se guarda quién marcó uno como atendido a mano. Cada persona ve los
 * suyos.
 */
export const AVISOS_POR_PAGINA = 20;

export const TIPOS_AVISO = [
  'cliente_sin_atender',
  'proforma_sin_respuesta',
  'descuento_por_aprobar',
] as const;
export type TipoAviso = (typeof TIPOS_AVISO)[number];

export const ETIQUETAS_TIPOS_AVISO: Readonly<Record<TipoAviso, string>> = {
  cliente_sin_atender: 'Cliente sin atender',
  proforma_sin_respuesta: 'Proforma sin respuesta',
  descuento_por_aprobar: 'Descuento por aprobar',
};

/**
 * Avisos que la persona puede dar por atendidos a mano (por ejemplo, el cliente respondió
 * por teléfono). El de descuento solo desaparece al aprobarlo o al cambiar la proforma.
 */
export const TIPOS_AVISO_ATENDIBLES = ['cliente_sin_atender', 'proforma_sin_respuesta'] as const;
export type TipoAvisoAtendible = (typeof TIPOS_AVISO_ATENDIBLES)[number];

export const avisoSchema = z.object({
  tipo: z.enum(TIPOS_AVISO),
  /** La solicitud o la proforma que lo causa. */
  id: z.uuid(),
  cliente: z.string(),
  /** Mensaje de la solicitud o número de la proforma. */
  detalle: z.string(),
  /** Vendedor dueño (útil en los descuentos por aprobar, que son de otros). */
  vendedor: z.string(),
  /** Día de Lima desde el que se cuenta: registro de la solicitud o emisión de la proforma. */
  desde: z.iso.date(),
  /** Días que lleva sin atender. */
  dias: z.number().int(),
});
export type Aviso = z.infer<typeof avisoSchema>;

export const filtroAvisosSchema = z.object({
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroAvisos = z.infer<typeof filtroAvisosSchema>;

export const respuestaAvisosSchema = z.object({
  elementos: z.array(avisoSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaAvisos = z.infer<typeof respuestaAvisosSchema>;

export const atencionAvisoSchema = z.object({
  tipo: z.enum(TIPOS_AVISO_ATENDIBLES, { error: 'Ese aviso no se puede marcar como atendido' }),
  id: z.uuid('Aviso no válido'),
});
export type AtencionAviso = z.infer<typeof atencionAvisoSchema>;
