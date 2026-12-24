import { z } from 'zod';

export const AUDITORIA_POR_PAGINA = 20;

/** Tipos de cambio que hoy quedan en la auditoría. Cada módulo agrega los suyos. */
export const TIPOS_AUDITORIA = [
  'invitar',
  'cambiar_rol',
  'desactivar',
  'reactivar',
  'cambiar_permisos',
  'editar_empresa',
  'cambiar_logo',
  'crear_cliente',
  'editar_cliente',
  'crear_producto',
  'editar_producto',
  'cambiar_precio_lista',
  'configurar_proformas',
  'crear_proforma',
  'editar_proforma',
  'cambiar_estado_proforma',
  'aprobar_descuento_proforma',
  'configurar_ventas',
  'crear_almacen',
  'editar_almacen',
  'crear_proveedor',
  'editar_proveedor',
  'crear_orden_compra',
  'editar_orden_compra',
  'cambiar_estado_orden_compra',
  'registrar_recepcion',
  'anular_recepcion',
  'registrar_ajuste',
  'registrar_transferencia',
  'registrar_fraccionamiento',
  'crear_pedido',
  'aprobar_pedido',
  'anular_pedido',
  'registrar_despacho',
  'preparar_despacho',
  'corregir_despacho',
  'anular_despacho',
  'configurar_inventario',
  'crear_solicitud',
  'seguir_solicitud',
  'cerrar_solicitud',
] as const;
export type TipoAuditoria = (typeof TIPOS_AUDITORIA)[number];

export const ETIQUETAS_TIPOS_AUDITORIA: Readonly<Record<TipoAuditoria, string>> = {
  invitar: 'Invitación',
  cambiar_rol: 'Cambio de rol',
  desactivar: 'Desactivación',
  reactivar: 'Reactivación',
  cambiar_permisos: 'Cambio de permisos',
  editar_empresa: 'Datos de la empresa',
  cambiar_logo: 'Logo',
  crear_cliente: 'Cliente nuevo',
  editar_cliente: 'Datos de cliente',
  crear_producto: 'Producto nuevo',
  editar_producto: 'Datos de producto',
  cambiar_precio_lista: 'Precio de lista',
  configurar_proformas: 'Configuración de proformas',
  crear_proforma: 'Proforma nueva',
  editar_proforma: 'Cambios en proforma',
  cambiar_estado_proforma: 'Estado de proforma',
  aprobar_descuento_proforma: 'Descuento aprobado',
  configurar_ventas: 'Opciones de ventas',
  crear_almacen: 'Almacén nuevo',
  editar_almacen: 'Datos de almacén',
  crear_proveedor: 'Proveedor nuevo',
  editar_proveedor: 'Datos de proveedor',
  crear_orden_compra: 'Orden de compra nueva',
  editar_orden_compra: 'Cambios en orden de compra',
  cambiar_estado_orden_compra: 'Estado de orden de compra',
  registrar_recepcion: 'Recepción de compra',
  anular_recepcion: 'Anulación de recepción',
  registrar_ajuste: 'Ajuste de stock',
  registrar_transferencia: 'Transferencia entre almacenes',
  registrar_fraccionamiento: 'Fraccionamiento',
  crear_pedido: 'Pedido creado',
  aprobar_pedido: 'Pedido aprobado',
  anular_pedido: 'Pedido anulado',
  registrar_despacho: 'Despacho de pedido (sale del stock)',
  preparar_despacho: 'Despacho preparado',
  corregir_despacho: 'Despacho corregido',
  anular_despacho: 'Despacho anulado',
  configurar_inventario: 'Opciones de inventario',
  crear_solicitud: 'Solicitud de cliente',
  seguir_solicitud: 'Seguimiento de solicitud',
  cerrar_solicitud: 'Solicitud ganada o perdida',
};

/** Perú no cambia de hora en el año: Lima siempre está a UTC−5. */
export const ZONA_HORARIA = 'America/Lima';
const DESFASE_LIMA = '-05:00';

/** Momento (UTC) en que empieza un día de Lima, dado como AAAA-MM-DD. */
export function inicioDelDiaEnLima(dia: string): Date {
  return new Date(`${dia}T00:00:00${DESFASE_LIMA}`);
}

/** Los formularios mandan "" cuando un campo queda vacío: se trata como no enviado. */
const opcional = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

const diaSchema = z.iso.date({ error: 'Fecha no válida' });

/** Filtros del listado de auditoría (vienen en la URL). Las fechas son días de Lima. */
export const filtroAuditoriaSchema = z
  .object({
    desde: opcional(diaSchema),
    hasta: opcional(diaSchema),
    usuarioId: opcional(z.uuid('Usuario no válido')),
    tipo: opcional(z.enum(TIPOS_AUDITORIA, { error: 'Tipo no válido' })),
    pagina: z.coerce.number().int().min(1).max(10_000).default(1),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, {
    error: 'La fecha inicial no puede ser posterior a la final',
    path: ['hasta'],
  });
export type FiltroAuditoria = z.infer<typeof filtroAuditoriaSchema>;

const personaSchema = z.object({ id: z.uuid(), nombre: z.string() });

export const registroAuditoriaSchema = z.object({
  id: z.uuid(),
  /** Momento en UTC; la pantalla lo muestra en hora de Lima. */
  fecha: z.iso.datetime(),
  /** Quién hizo el cambio. Vacío si lo hizo el sistema. */
  autor: personaSchema.nullable(),
  tipo: z.string(),
  /** A quién o a qué se le hizo el cambio: una persona, un rol, la empresa, un cliente, un producto, un almacén, un proveedor o una orden de compra. */
  objetivo: z.string().nullable(),
  /** Antes y después, en frases. */
  detalle: z.array(z.string()),
});
export type RegistroAuditoria = z.infer<typeof registroAuditoriaSchema>;

export const respuestaAuditoriaSchema = z.object({
  elementos: z.array(registroAuditoriaSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
  /** Personas que hicieron algún cambio en la empresa, para el filtro "Usuario". */
  autores: z.array(personaSchema),
});
export type RespuestaAuditoria = z.infer<typeof respuestaAuditoriaSchema>;
