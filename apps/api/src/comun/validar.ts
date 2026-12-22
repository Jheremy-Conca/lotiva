import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Valida lo que envía el navegador. Si no cumple, responde 400 con los motivos. */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.infer<T> {
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) {
    throw new BadRequestException(resultado.error.issues.map((problema) => problema.message));
  }
  return resultado.data;
}
