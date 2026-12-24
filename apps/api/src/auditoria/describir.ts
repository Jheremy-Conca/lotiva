import { ETIQUETAS_PERMISOS, PERMISOS, type Permiso } from '@lotiva/shared';

type Valor = unknown;

function campo(valor: Valor, nombre: string): unknown {
  return typeof valor === 'object' && valor !== null
    ? (valor as Record<string, unknown>)[nombre]
    : undefined;
}

function texto(valor: Valor, nombre: string): string | undefined {
  const dato = campo(valor, nombre);
  return typeof dato === 'string' ? dato : undefined;
}

function permisos(valor: Valor): Permiso[] | undefined {
  const dato = campo(valor, 'permisos');
  if (!Array.isArray(dato)) return undefined;
  return PERMISOS.filter((permiso) => dato.includes(permiso));
}

const estado = (activa: boolean) => (activa ? 'Activa' : 'Desactivada');
const estadoCliente = (activo: boolean) => (activo ? 'Activo' : 'Desactivado');

const CAMPOS_EMPRESA: readonly [string, string][] = [
  ['razonSocial', 'Razón social'],
  ['nombreComercial', 'Nombre comercial'],
  ['direccion', 'Dirección'],
];

const CAMPOS_CLIENTE: readonly [string, string][] = [
  ['documento', 'Documento'],
  ['nombre', 'Nombre'],
  ['direccion', 'Dirección'],
  ['vendedor', 'Vendedor'],
  ['notas', 'Notas'],
  ['contactos', 'Contactos'],
];

const CAMPOS_ALMACEN: readonly [string, string][] = [
  ['nombre', 'Nombre'],
  ['direccion', 'Dirección'],
];

const CAMPOS_PROVEEDOR: readonly [string, string][] = [
  ['documento', 'Documento'],
  ['nombre', 'Razón social'],
  ['direccion', 'Dirección'],
  ['contacto', 'Contacto'],
  ['notas', 'Notas'],
];

const CAMPOS_PRODUCTO: readonly [string, string][] = [
  ['codigo', 'Código'],
  ['nombre', 'Nombre'],
  ['categoria', 'Categoría'],
  ['unidadBase', 'Unidad base'],
  ['presentaciones', 'Presentaciones'],
];

const CAMPOS_PROFORMAS: readonly [string, string][] = [
  ['serie', 'Serie'],
  ['siguienteNumero', 'Siguiente número'],
  ['tasaIgv', 'IGV'],
  ['diasVigencia', 'Días de vigencia'],
  ['condicionesPago', 'Condiciones de pago'],
  ['textoEncabezado', 'Texto del encabezado del PDF'],
  ['textoPie', 'Texto del pie del PDF'],
];

const CAMPOS_PROFORMA: readonly [string, string][] = [
  ['estado', 'Estado'],
  ['cliente', 'Cliente'],
  ['moneda', 'Moneda'],
  ['tipoCambio', 'Tipo de cambio'],
  ['diasVigencia', 'Días de vigencia'],
  ['condicionPago', 'Condición de pago'],
  ['lineas', 'Productos'],
  ['descuentos', 'Descuentos'],
  ['total', 'Total'],
];

const CAMPOS_APROBACION_DESCUENTO: readonly [string, string][] = [
  ['descuento', 'Descuento'],
  ['tope', 'Tope de la empresa'],
  ['lineas', 'Líneas con descuento'],
  ['descuentos', 'Total descontado'],
];

const CAMPOS_VENTAS: readonly [string, string][] = [
  ['topeDescuento', 'Tope de descuento sin aprobación'],
  ['diasAvisoSolicitud', 'Aviso de cliente sin atender'],
  ['diasAvisoProforma', 'Aviso de proforma sin respuesta'],
];

const CAMPOS_ORDEN_COMPRA: readonly [string, string][] = [
  ['estado', 'Estado'],
  ['proveedor', 'Proveedor'],
  ['almacen', 'Almacén'],
  ['moneda', 'Moneda'],
  ['tipoCambio', 'Tipo de cambio'],
  ['fechaEntrega', 'Entrega'],
  ['condicionPago', 'Condición de pago'],
  ['notas', 'Notas'],
  ['lineas', 'Productos'],
  ['total', 'Total'],
];

const CAMPOS_RECEPCION: readonly [string, string][] = [
  ['orden', 'Orden de compra'],
  ['proveedor', 'Proveedor'],
  ['almacen', 'Almacén'],
  ['factura', 'Factura'],
  ['guia', 'Guía'],
  ['tipoCambio', 'Tipo de cambio'],
  ['lineas', 'Productos'],
  ['costoTotal', 'Costo total'],
];

const CAMPOS_FRACCIONAMIENTO: readonly [string, string][] = [
  ['almacen', 'Almacén'],
  ['producto', 'Producto'],
  ['lote', 'Lote'],
  ['envases', 'Envases'],
  ['merma', 'Merma'],
  ['stock', 'Stock del lote'],
  ['costoMerma', 'Costo de la merma'],
  ['nota', 'Nota'],
];

const CAMPOS_PEDIDO: readonly [string, string][] = [
  ['proforma', 'Proforma'],
  ['cliente', 'Cliente'],
  ['almacen', 'Almacén'],
  ['total', 'Total'],
  ['lineas', 'Productos'],
  ['nota', 'Nota'],
];

const CAMPOS_SOLICITUD: readonly [string, string][] = [
  ['cliente', 'Cliente'],
  ['vendedor', 'Vendedor'],
  ['mensaje', 'Mensaje'],
  ['estado', 'Estado'],
  ['proforma', 'Proforma'],
  ['proximaAccion', 'Próxima acción'],
  ['proximaFecha', 'Fecha de la próxima acción'],
];

const CAMPOS_TRANSFERENCIA: readonly [string, string][] = [
  ['origen', 'Desde'],
  ['destino', 'Hacia'],
  ['nota', 'Nota'],
  ['lineas', 'Productos'],
];

const CAMPOS_AJUSTE: readonly [string, string][] = [
  ['tipo', 'Tipo'],
  ['almacen', 'Almacén'],
  ['motivo', 'Motivo'],
  ['lineas', 'Productos'],
  ['costoTotal', 'Costo total'],
];

/** Texto de un campo de la empresa; null o vacío se muestra como "(vacío)". */
function textoEmpresa(valor: unknown): string {
  return typeof valor === 'string' && valor ? valor : '(vacío)';
}

/** Frases de un alta: cada campo con valor. */
function creacion(campos: readonly [string, string][], nuevo: Valor): string[] {
  return campos
    .filter(([clave]) => texto(nuevo, clave))
    .map(([clave, etiqueta]) => `${etiqueta}: ${textoEmpresa(campo(nuevo, clave))}`);
}

/** Frases de un cambio: cada campo que cambió, antes → después. */
function edicion(campos: readonly [string, string][], anterior: Valor, nuevo: Valor): string[] {
  return campos
    .filter(([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined)
    .map(
      ([clave, etiqueta]) =>
        `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
    );
}

/**
 * Convierte el antes y el después guardados en frases para la pantalla.
 * `roles` traduce el código de cada rol de la empresa a su nombre.
 * Si los datos no tienen la forma esperada, devuelve una lista vacía.
 */
export function describirCambio(
  tipo: string,
  anterior: Valor,
  nuevo: Valor,
  roles: ReadonlyMap<string, string>,
): string[] {
  const nombreRol = (codigo: string) => roles.get(codigo) ?? codigo;

  switch (tipo) {
    case 'invitar': {
      const correo = texto(nuevo, 'correo');
      const rol = texto(nuevo, 'rol');
      return correo && rol ? [`Invitación a ${correo} con el rol ${nombreRol(rol)}`] : [];
    }
    case 'cambiar_rol': {
      const antes = texto(anterior, 'rol');
      const despues = texto(nuevo, 'rol');
      return antes && despues ? [`Rol: ${nombreRol(antes)} → ${nombreRol(despues)}`] : [];
    }
    case 'desactivar':
    case 'reactivar': {
      const antesCliente = campo(anterior, 'activo');
      const despuesCliente = campo(nuevo, 'activo');
      if (typeof antesCliente === 'boolean' && typeof despuesCliente === 'boolean') {
        return [`Estado: ${estadoCliente(antesCliente)} → ${estadoCliente(despuesCliente)}`];
      }
      const antes = campo(anterior, 'activa');
      const despues = campo(nuevo, 'activa');
      return typeof antes === 'boolean' && typeof despues === 'boolean'
        ? [`Estado: ${estado(antes)} → ${estado(despues)}`]
        : [];
    }
    case 'cambiar_permisos': {
      const antes = permisos(anterior);
      const despues = permisos(nuevo);
      if (!antes || !despues) return [];
      const lista = (valores: Permiso[]) => valores.map((p) => ETIQUETAS_PERMISOS[p]).join(', ');
      const agregados = despues.filter((p) => !antes.includes(p));
      const quitados = antes.filter((p) => !despues.includes(p));
      return [
        ...(agregados.length ? [`Permisos agregados: ${lista(agregados)}`] : []),
        ...(quitados.length ? [`Permisos quitados: ${lista(quitados)}`] : []),
      ];
    }
    case 'editar_empresa':
      return CAMPOS_EMPRESA.filter(
        ([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined,
      ).map(
        ([clave, etiqueta]) =>
          `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'crear_cliente':
      return CAMPOS_CLIENTE.filter(([clave]) => texto(nuevo, clave)).map(
        ([clave, etiqueta]) => `${etiqueta}: ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'editar_cliente':
      return CAMPOS_CLIENTE.filter(
        ([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined,
      ).map(
        ([clave, etiqueta]) =>
          `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'crear_producto':
      return CAMPOS_PRODUCTO.filter(([clave]) => texto(nuevo, clave)).map(
        ([clave, etiqueta]) => `${etiqueta}: ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'editar_producto':
      return CAMPOS_PRODUCTO.filter(
        ([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined,
      ).map(
        ([clave, etiqueta]) =>
          `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'cambiar_precio_lista': {
      const antes = campo(anterior, 'precioLista');
      const despues = campo(nuevo, 'precioLista');
      if (antes === undefined || despues === undefined) return [];
      const motivo = texto(nuevo, 'motivo');
      return [
        `Precio de lista: ${textoEmpresa(antes)} → ${textoEmpresa(despues)}`,
        ...(motivo ? [`Motivo: ${motivo}`] : []),
      ];
    }
    case 'configurar_proformas':
      return CAMPOS_PROFORMAS.filter(
        ([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined,
      ).map(
        ([clave, etiqueta]) =>
          `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'crear_proforma':
      return CAMPOS_PROFORMA.filter(([clave]) => texto(nuevo, clave)).map(
        ([clave, etiqueta]) => `${etiqueta}: ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'editar_proforma':
      return CAMPOS_PROFORMA.filter(
        ([clave]) => campo(anterior, clave) !== undefined && campo(nuevo, clave) !== undefined,
      ).map(
        ([clave, etiqueta]) =>
          `${etiqueta}: ${textoEmpresa(campo(anterior, clave))} → ${textoEmpresa(campo(nuevo, clave))}`,
      );
    case 'aprobar_descuento_proforma':
      return creacion(CAMPOS_APROBACION_DESCUENTO, nuevo);
    case 'configurar_ventas':
      return edicion(CAMPOS_VENTAS, anterior, nuevo);
    case 'crear_orden_compra':
      return creacion(CAMPOS_ORDEN_COMPRA, nuevo);
    case 'editar_orden_compra':
      return edicion(CAMPOS_ORDEN_COMPRA, anterior, nuevo);
    case 'registrar_recepcion':
      return creacion(CAMPOS_RECEPCION, nuevo);
    case 'registrar_ajuste':
      return creacion(CAMPOS_AJUSTE, nuevo);
    case 'registrar_transferencia':
      return creacion(CAMPOS_TRANSFERENCIA, nuevo);
    case 'registrar_fraccionamiento':
      return creacion(CAMPOS_FRACCIONAMIENTO, nuevo);
    case 'crear_pedido':
      return creacion(CAMPOS_PEDIDO, nuevo);
    case 'crear_solicitud':
      return creacion(CAMPOS_SOLICITUD, nuevo);
    case 'seguir_solicitud':
      return edicion(CAMPOS_SOLICITUD, anterior, nuevo);
    case 'aprobar_pedido':
    case 'anular_pedido':
    case 'cerrar_solicitud':
    case 'anular_recepcion':
    case 'cambiar_estado_orden_compra':
    case 'cambiar_estado_proforma': {
      const motivo = texto(nuevo, 'motivo');
      return [
        `Estado: ${textoEmpresa(campo(anterior, 'estado'))} → ${textoEmpresa(campo(nuevo, 'estado'))}`,
        ...(motivo ? [`Motivo: ${motivo}`] : []),
      ];
    }
    case 'crear_almacen':
      return creacion(CAMPOS_ALMACEN, nuevo);
    case 'editar_almacen':
      return edicion(CAMPOS_ALMACEN, anterior, nuevo);
    case 'crear_proveedor':
      return creacion(CAMPOS_PROVEEDOR, nuevo);
    case 'editar_proveedor':
      return edicion(CAMPOS_PROVEEDOR, anterior, nuevo);
    case 'cambiar_logo': {
      const antes = campo(anterior, 'logo');
      const despues = campo(nuevo, 'logo');
      if (!antes && despues) return ['Logo: subido'];
      if (antes && despues) return ['Logo: reemplazado'];
      if (antes && !despues) return ['Logo: quitado'];
      return [];
    }
    default:
      return [];
  }
}
