import { z } from 'zod';
import { descuentoSchema } from './montos.js';

/**
 * Opciones de ventas de cada empresa (etapa 3b, decisión 0016): tope de descuento sin
 * aprobación y días tras los que se avisa de clientes sin atender y proformas sin respuesta.
 */
export const MAXIMO_DIAS_AVISO = 90;

/** Valores con los que empieza cada empresa hasta que los cambie. */
export const OPCIONES_VENTAS_INICIALES = {
  topeDescuento: '5',
  diasAvisoSolicitud: 3,
  diasAvisoProforma: 3,
};

export const opcionesVentasSchema = z.object({
  /** Porcentaje: un descuento mayor pide aprobación antes de emitir. */
  topeDescuento: z.string(),
  /** Días tras los que una solicitud por cotizar sale como "cliente sin atender". */
  diasAvisoSolicitud: z.number().int(),
  /** Días tras los que una proforma emitida sin respuesta sale como aviso. */
  diasAvisoProforma: z.number().int(),
});
export type OpcionesVentas = z.infer<typeof opcionesVentasSchema>;

const diasSchema = (nombre: string) =>
  z.coerce
    .number({ error: `Escribe ${nombre}` })
    .int('Debe ser un número entero de días')
    .min(1, 'Debe ser al menos 1 día')
    .max(MAXIMO_DIAS_AVISO, `No puede pasar de ${String(MAXIMO_DIAS_AVISO)} días`);

export const cambioOpcionesVentasSchema = z.object({
  topeDescuento: descuentoSchema,
  diasAvisoSolicitud: diasSchema('los días para el aviso de clientes'),
  diasAvisoProforma: diasSchema('los días para el aviso de proformas'),
});
export type CambioOpcionesVentas = z.infer<typeof cambioOpcionesVentasSchema>;
