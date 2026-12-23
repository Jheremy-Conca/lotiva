import { z } from 'zod';
import { PERMISOS } from './permisos.js';

/** Reglas de la contraseña. Supabase Auth aplica las mismas (supabase/config.jsonc). */
export const LARGO_MINIMO_CONTRASENA = 10;

export const contrasenaSchema = z
  .string()
  .min(LARGO_MINIMO_CONTRASENA, `Debe tener al menos ${String(LARGO_MINIMO_CONTRASENA)} caracteres`)
  .max(72, 'Debe tener como máximo 72 caracteres')
  .regex(/\p{L}/u, 'Debe tener al menos una letra')
  .regex(/\p{N}/u, 'Debe tener al menos un número');

export const correoSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Correo no válido').max(254, 'Correo demasiado largo'));

/** Formulario de inicio de sesión. Supabase Auth valida la contraseña real. */
export const inicioSesionSchema = z.object({
  correo: correoSchema,
  contrasena: z.string().min(1, 'Escribe tu contraseña'),
});

/** Formulario para pedir el enlace de recuperación. */
export const recuperarContrasenaSchema = z.object({ correo: correoSchema });

/** Formulario de contraseña nueva: cumple las reglas y se repite igual. */
export const nuevaContrasenaSchema = z
  .object({
    contrasena: contrasenaSchema,
    repetir: z.string(),
  })
  .refine((datos) => datos.contrasena === datos.repetir, {
    error: 'Las contraseñas no coinciden',
    path: ['repetir'],
  });

/** Lo que envía quien invita. La empresa nunca viene aquí: sale de la sesión. */
export const invitacionSchema = z.object({
  correo: correoSchema,
  nombre: z.string().trim().min(1, 'Escribe el nombre').max(120, 'Nombre demasiado largo'),
  rolCodigo: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Rol no válido'),
});
export type Invitacion = z.infer<typeof invitacionSchema>;

export const respuestaInvitacionSchema = z.object({
  usuarioId: z.uuid(),
  /** true si se le envió un correo para crear su cuenta; false si ya tenía cuenta. */
  cuentaNueva: z.boolean(),
});
export type RespuestaInvitacion = z.infer<typeof respuestaInvitacionSchema>;

export const empresaActivaSchema = z.object({ empresaId: z.uuid('Empresa no válida') });

const empresaResumenSchema = z.object({
  id: z.uuid(),
  razonSocial: z.string(),
  nombreComercial: z.string().nullable(),
});

export const respuestaSesionSchema = z.object({
  usuario: z.object({ id: z.uuid(), nombre: z.string(), correo: z.string() }),
  /** Empresas donde la persona es miembro activo. */
  empresas: z.array(empresaResumenSchema),
  /** Vacía si aún no eligió empresa (pertenece a varias) o no tiene ninguna. */
  empresaActiva: empresaResumenSchema
    .extend({
      rol: z.object({ codigo: z.string(), nombre: z.string() }),
      /** Vacío si la empresa no tiene logo. */
      logoId: z.string().nullable(),
    })
    .nullable(),
  permisos: z.array(z.enum(PERMISOS)),
});
export type RespuestaSesion = z.infer<typeof respuestaSesionSchema>;
