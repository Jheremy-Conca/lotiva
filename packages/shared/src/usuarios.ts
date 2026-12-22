import { z } from 'zod';
import { PERMISOS } from './permisos.js';

export const USUARIOS_POR_PAGINA = 20;

/** Filtros del listado de usuarios (vienen en la URL). */
export const filtroUsuariosSchema = z.object({
  busqueda: z.string().trim().max(100, 'Búsqueda demasiado larga').optional(),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroUsuarios = z.infer<typeof filtroUsuariosSchema>;

const rolResumenSchema = z.object({ id: z.uuid(), codigo: z.string(), nombre: z.string() });

export const miembroSchema = z.object({
  usuarioId: z.uuid(),
  nombre: z.string(),
  correo: z.string(),
  rol: rolResumenSchema,
  activa: z.boolean(),
});
export type Miembro = z.infer<typeof miembroSchema>;

export const respuestaUsuariosSchema = z.object({
  elementos: z.array(miembroSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaUsuarios = z.infer<typeof respuestaUsuariosSchema>;

export const cambioRolSchema = z.object({
  rolCodigo: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Rol no válido'),
});

export const cambioActivoSchema = z.object({
  activa: z.boolean({ error: 'Indica si queda activo o no' }),
});

export const rolConPermisosSchema = rolResumenSchema.extend({
  permisos: z.array(z.enum(PERMISOS)),
  /** false para el Administrador: sus permisos no se cambian. */
  editable: z.boolean(),
});
export type RolConPermisos = z.infer<typeof rolConPermisosSchema>;

export const respuestaRolesSchema = z.array(rolConPermisosSchema);

export const cambioPermisosSchema = z.object({
  permisos: z
    .array(z.enum(PERMISOS, { error: 'Permiso no válido' }))
    .max(PERMISOS.length)
    .transform((lista) => PERMISOS.filter((permiso) => lista.includes(permiso))),
});
