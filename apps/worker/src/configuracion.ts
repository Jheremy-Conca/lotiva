import { z } from 'zod';

const esquema = z.object({
  DATABASE_URL: z
    .string({ error: 'Falta DATABASE_URL' })
    .startsWith('postgres', 'DATABASE_URL debe ser una conexión de PostgreSQL'),
});

export type Configuracion = z.infer<typeof esquema>;

/** Lee y valida la configuración del worker. Falla al inicio si falta algo. */
export function leerConfiguracion(entorno: NodeJS.ProcessEnv): Configuracion {
  const resultado = esquema.safeParse(entorno);
  if (!resultado.success) {
    throw new Error(resultado.error.issues.map((problema) => problema.message).join('; '));
  }
  return resultado.data;
}
