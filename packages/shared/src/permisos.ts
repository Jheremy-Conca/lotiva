/**
 * Lista fija de permisos del sistema. Cada módulo agrega los suyos aquí.
 * La API valida estos permisos en cada operación.
 */
export const PERMISOS = [
  'empresa.ver',
  'empresa.editar',
  'usuarios.ver',
  'usuarios.invitar',
  'usuarios.editar',
  'roles.ver',
  'roles.editar',
  'auditoria.ver',
] as const;

export type Permiso = (typeof PERMISOS)[number];

export type CodigoRolBase = 'administrador' | 'encargado' | 'vendedor' | 'solo_lectura';

/**
 * Roles con los que empieza cada empresa. El Administrador siempre tiene todos
 * los permisos; los demás se pueden cambiar desde la pantalla de roles.
 */
export const ROLES_BASE: Readonly<
  Record<CodigoRolBase, { nombre: string; permisos: readonly Permiso[] }>
> = {
  administrador: { nombre: 'Administrador', permisos: PERMISOS },
  encargado: { nombre: 'Encargado de área', permisos: ['empresa.ver', 'usuarios.ver'] },
  vendedor: { nombre: 'Vendedor', permisos: ['empresa.ver'] },
  solo_lectura: { nombre: 'Solo lectura', permisos: ['empresa.ver'] },
};

export function esPermiso(valor: string): valor is Permiso {
  return (PERMISOS as readonly string[]).includes(valor);
}
