import { z } from 'zod';
import { tasaIgvSchema } from './montos.js';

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
};

export const configuracionProformasSchema = z.object({
  serie: z.string(),
  /** Número que recibirá la próxima proforma de esta serie. */
  siguienteNumero: z.number().int(),
  /** Porcentaje, como texto ("18"). */
  tasaIgv: z.string(),
  diasVigencia: z.number().int(),
  condicionesPago: z.array(z.string()),
});
export type ConfiguracionProformas = z.infer<typeof configuracionProformasSchema>;

const enteroSchema = (nombre: string, minimo: number, maximo: number) =>
  z.coerce
    .number({ error: `Escribe ${nombre}` })
    .int(`${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} debe ser un número entero`)
    .min(minimo, `Debe ser al menos ${String(minimo)}`)
    .max(maximo, `No puede pasar de ${String(maximo)}`);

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
});
export type CambioConfiguracionProformas = z.infer<typeof cambioConfiguracionProformasSchema>;
