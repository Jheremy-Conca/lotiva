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
  'clientes.ver',
  'clientes.editar',
  'productos.ver',
  'productos.editar',
  'importaciones.usar',
  'proformas.ver',
  'proformas.crear',
  'proformas.editar',
  'proformas.aprobar',
  'proformas.anular',
] as const;

export type Permiso = (typeof PERMISOS)[number];

/** Nombre de cada permiso para mostrar en pantalla. */
export const ETIQUETAS_PERMISOS: Readonly<Record<Permiso, string>> = {
  'empresa.ver': 'Ver datos de la empresa',
  'empresa.editar': 'Editar datos de la empresa',
  'usuarios.ver': 'Ver usuarios',
  'usuarios.invitar': 'Invitar usuarios',
  'usuarios.editar': 'Cambiar rol y desactivar usuarios',
  'roles.ver': 'Ver roles y permisos',
  'roles.editar': 'Cambiar permisos de los roles',
  'auditoria.ver': 'Ver auditoría',
  'clientes.ver': 'Ver clientes',
  'clientes.editar': 'Crear y editar clientes',
  'productos.ver': 'Ver productos',
  'productos.editar': 'Crear y editar productos y categorías',
  'importaciones.usar': 'Importar clientes y productos desde Excel',
  'proformas.ver': 'Ver proformas',
  'proformas.crear': 'Crear proformas y editar las propias',
  'proformas.editar': 'Editar proformas de otros vendedores',
  'proformas.aprobar': 'Aprobar o rechazar proformas de otros',
  'proformas.anular': 'Anular proformas',
};

/** El rol Administrador siempre tiene todos los permisos y no se puede cambiar. */
export const CODIGO_ROL_ADMINISTRADOR = 'administrador';

/** Permisos que solo tiene el Administrador: no se pueden dar a otro rol. */
export const PERMISOS_SOLO_ADMINISTRADOR: readonly Permiso[] = ['auditoria.ver'];

export type CodigoRolBase = 'administrador' | 'encargado' | 'vendedor' | 'solo_lectura';

/**
 * Roles con los que empieza cada empresa. El Administrador siempre tiene todos
 * los permisos; los demás se pueden cambiar desde la pantalla de roles.
 */
export const ROLES_BASE: Readonly<
  Record<CodigoRolBase, { nombre: string; permisos: readonly Permiso[] }>
> = {
  administrador: { nombre: 'Administrador', permisos: PERMISOS },
  encargado: {
    nombre: 'Encargado de área',
    permisos: [
      'empresa.ver',
      'usuarios.ver',
      'clientes.ver',
      'clientes.editar',
      'productos.ver',
      'productos.editar',
      'importaciones.usar',
      'proformas.ver',
      'proformas.crear',
      'proformas.editar',
      'proformas.aprobar',
      'proformas.anular',
    ],
  },
  vendedor: {
    nombre: 'Vendedor',
    permisos: [
      'empresa.ver',
      'clientes.ver',
      'clientes.editar',
      'productos.ver',
      'proformas.ver',
      'proformas.crear',
    ],
  },
  solo_lectura: {
    nombre: 'Solo lectura',
    permisos: ['empresa.ver', 'clientes.ver', 'productos.ver', 'proformas.ver'],
  },
};

export function esPermiso(valor: string): valor is Permiso {
  return (PERMISOS as readonly string[]).includes(valor);
}
