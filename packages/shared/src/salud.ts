import { z } from 'zod';

/** Respuesta de `GET /salud`: indica que la API está en línea. */
export const respuestaSaludSchema = z.object({
  estado: z.literal('ok'),
  sistema: z.string().min(1),
});

export type RespuestaSalud = z.infer<typeof respuestaSaludSchema>;
