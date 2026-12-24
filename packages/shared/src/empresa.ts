import { z } from 'zod';

/** Logo: hasta 1 MB, solo PNG, JPG o WebP. Lo valida la API por su contenido. */
export const LOGO_TAMANO_MAXIMO = 1024 * 1024;
export const TIPOS_LOGO = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const datosEmpresaSchema = z.object({
  id: z.uuid(),
  ruc: z.string(),
  razonSocial: z.string(),
  nombreComercial: z.string().nullable(),
  direccion: z.string().nullable(),
  /** Cambia cada vez que se sube un logo nuevo. Vacío si no hay logo. */
  logoId: z.string().nullable(),
  /** Opción de la empresa: todo ingreso de stock pide vencimiento. */
  vencimientoObligatorio: z.boolean(),
});
export type DatosEmpresa = z.infer<typeof datosEmpresaSchema>;

/** Texto opcional: sin espacios a los lados; si queda vacío, se guarda vacío (null). */
const textoOpcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .nullable()
    .transform((valor) => (valor ? valor : null));

/** Datos que se pueden cambiar. El RUC solo se ve. */
export const cambioEmpresaSchema = z
  .object({
    razonSocial: z
      .string({ error: 'Escribe la razón social' })
      .trim()
      .min(1, 'Escribe la razón social')
      .max(200, 'La razón social es demasiado larga'),
    nombreComercial: textoOpcional(200, 'El nombre comercial es demasiado largo'),
    direccion: textoOpcional(300, 'La dirección es demasiado larga'),
    ruc: z.undefined({ error: 'El RUC no se puede cambiar' }).optional(),
  })
  .transform(({ razonSocial, nombreComercial, direccion }) => ({
    razonSocial,
    nombreComercial,
    direccion,
  }));
export type CambioEmpresa = z.infer<typeof cambioEmpresaSchema>;

/** Opciones de inventario de la empresa (paso 5b). */
export const opcionesInventarioSchema = z.object({
  vencimientoObligatorio: z.boolean({ error: 'Indica si el vencimiento es obligatorio' }),
});
export type OpcionesInventario = z.infer<typeof opcionesInventarioSchema>;
