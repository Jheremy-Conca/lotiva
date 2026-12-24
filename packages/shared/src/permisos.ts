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
  'proformas.anular',
  'proformas.aprobar_descuentos',
  'almacenes.editar',
  'proveedores.ver',
  'proveedores.editar',
  'ordenes_compra.ver',
  'ordenes_compra.editar',
  'ordenes_compra.anular',
  'inventario.ver',
  'inventario.costos',
  'inventario.mover',
  'inventario.anular',
  'pedidos.ver',
  'pedidos.crear',
  'pedidos.aprobar',
  'pedidos.despachar',
  'solicitudes.usar',
  'solicitudes.ver_todas',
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
  'proformas.crear': 'Crear, editar y emitir sus propias proformas',
  'proformas.editar': 'Editar y emitir proformas de otros vendedores',
  'proformas.anular': 'Anular proformas',
  'proformas.aprobar_descuentos': 'Aprobar descuentos sobre el tope en proformas de otros',
  'almacenes.editar': 'Crear, editar y desactivar almacenes',
  'proveedores.ver': 'Ver proveedores',
  'proveedores.editar': 'Crear y editar proveedores',
  'ordenes_compra.ver': 'Ver órdenes de compra (con sus costos)',
  'ordenes_compra.editar': 'Crear, editar y emitir órdenes de compra',
  'ordenes_compra.anular': 'Anular órdenes de compra',
  'inventario.ver': 'Ver stock, lotes, recepciones y kardex',
  'inventario.costos': 'Ver costos del inventario',
  'inventario.mover': 'Recibir compras, ajustar, transferir y fraccionar',
  'inventario.anular': 'Anular recepciones y movimientos de stock',
  'pedidos.ver': 'Ver pedidos',
  'pedidos.crear': 'Crear pedidos desde sus proformas',
  'pedidos.aprobar': 'Aprobar y anular pedidos (reserva y libera stock)',
  'pedidos.despachar': 'Despachar pedidos aprobados (saca el stock reservado)',
  'solicitudes.usar': 'Registrar y seguir sus propias solicitudes de clientes',
  'solicitudes.ver_todas': 'Ver, registrar y seguir las solicitudes de todos los vendedores',
};

/** El rol Administrador siempre tiene todos los permisos y no se puede cambiar. */
export const CODIGO_ROL_ADMINISTRADOR = 'administrador';

/** Permisos que solo tiene el Administrador: no se pueden dar a otro rol. */
export const PERMISOS_SOLO_ADMINISTRADOR: readonly Permiso[] = ['auditoria.ver'];

export type CodigoRolBase = 'administrador' | 'encargado' | 'almacen' | 'vendedor' | 'solo_lectura';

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
      'proformas.anular',
      'proformas.aprobar_descuentos',
      'proveedores.ver',
      'proveedores.editar',
      'ordenes_compra.ver',
      'ordenes_compra.editar',
      'ordenes_compra.anular',
      'inventario.ver',
      'inventario.costos',
      'inventario.mover',
      'inventario.anular',
      'pedidos.ver',
      'pedidos.crear',
      'pedidos.aprobar',
      'pedidos.despachar',
      'solicitudes.usar',
      'solicitudes.ver_todas',
    ],
  },
  almacen: {
    nombre: 'Almacén',
    permisos: [
      'empresa.ver',
      'productos.ver',
      'proveedores.ver',
      'inventario.ver',
      'inventario.mover',
      'pedidos.ver',
      'pedidos.despachar',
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
      'inventario.ver',
      'pedidos.ver',
      'pedidos.crear',
      'solicitudes.usar',
    ],
  },
  solo_lectura: {
    nombre: 'Solo lectura',
    permisos: [
      'empresa.ver',
      'clientes.ver',
      'productos.ver',
      'proformas.ver',
      'proveedores.ver',
      'inventario.ver',
      'pedidos.ver',
    ],
  },
};

export function esPermiso(valor: string): valor is Permiso {
  return (PERMISOS as readonly string[]).includes(valor);
}
