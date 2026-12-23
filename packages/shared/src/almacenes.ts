import { z } from 'zod';

/** Lugar donde se guarda stock. Cada empresa tiene los suyos; el nombre no se repite. */
export const datosAlmacenSchema = z.object({
  nombre: z
    .string({ error: 'Escribe el nombre del almacén' })
    .trim()
    .min(1, 'Escribe el nombre del almacén')
    .max(80, 'Nombre demasiado largo'),
  direccion: z
    .string()
    .trim()
    .max(300, 'Dirección demasiado larga')
    .transform((valor) => (valor === '' ? null : valor))
    .nullable()
    .default(null),
});
export type DatosAlmacen = z.infer<typeof datosAlmacenSchema>;

export const almacenSchema = z.object({
  id: z.uuid(),
  nombre: z.string(),
  direccion: z.string().nullable(),
  activo: z.boolean(),
});
export type Almacen = z.infer<typeof almacenSchema>;

/** Todos los almacenes de la empresa (son pocos: no se paginan). */
export const respuestaAlmacenesSchema = z.array(almacenSchema);

export const cambioActivoAlmacenSchema = z.object({
  activo: z.boolean({ error: 'Indica si queda activo o no' }),
});
