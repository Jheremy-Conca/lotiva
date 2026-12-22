import { z } from 'zod';

const esquema = z.object({
  API_PUERTO: z.coerce.number().int().positive().default(3001),
  DATABASE_URL_API: z
    .string({ error: 'Falta DATABASE_URL_API' })
    .startsWith('postgres', 'DATABASE_URL_API debe ser una conexión de PostgreSQL'),
});

export type ConfiguracionApi = z.infer<typeof esquema>;

/** Lee y valida la configuración de la API. Falla al inicio si falta algo. */
export function leerConfiguracion(entorno: NodeJS.ProcessEnv): ConfiguracionApi {
  const resultado = esquema.safeParse(entorno);
  if (!resultado.success) {
    throw new Error(resultado.error.issues.map((problema) => problema.message).join('; '));
  }
  return resultado.data;
}
