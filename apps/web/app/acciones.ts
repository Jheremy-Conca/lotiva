'use server';

import {
  ajusteSchema,
  transferenciaSchema,
  consultaLotesDisponiblesSchema,
  datosAjusteSchema,
  datosTransferenciaSchema,
  datosFraccionamientoSchema,
  fraccionamientoSchema,
  anulacionPedidoSchema,
  datosDespachoSchema,
  anulacionDespachoSchema,
  correccionDespachoSchema,
  despachoSchema,
  opcionesInventarioSchema,
  aprobacionDescuentoSchema,
  atencionAvisoSchema,
  cambioOpcionesVentasSchema,
  datosEmpresaSchema,
  datosPedidoSchema,
  pedidoSchema,
  respuestaLotesDisponiblesSchema,
  type RespuestaLotesDisponibles,
  type Producto,
  IMPORTACION_TAMANO_MAXIMO,
  LOGO_TAMANO_MAXIMO,
  TIPOS_IMPORTACION,
  huellaSchema,
  resultadoImportacionSchema,
  vistaPreviaImportacionSchema,
  type ResultadoImportacion,
  type VistaPreviaImportacion,
  cambioActivaCategoriaSchema,
  cambioActivoClienteSchema,
  cambioActivoProductoSchema,
  categoriaSchema,
  datosCategoriaSchema,
  datosProductoSchema,
  cambioPrecioListaSchema,
  productoSchema,
  clienteDuplicadoSchema,
  clienteSchema,
  datosClienteSchema,
  cambioActivoSchema,
  cambioEmpresaSchema,
  cambioConfiguracionProformasSchema,
  cambioPermisosSchema,
  cambioRolSchema,
  invitacionSchema,
  respuestaInvitacionSchema,
  anulacionProformaSchema,
  emisionProformaSchema,
  consultaPrecioSugeridoSchema,
  datosProformaSchema,
  precioSugeridoSchema,
  proformaSchema,
  respuestaClientesSchema,
  respuestaProductosSchema,
  almacenSchema,
  cambioActivoAlmacenSchema,
  datosAlmacenSchema,
  cambioActivoProveedorSchema,
  datosProveedorSchema,
  proveedorDuplicadoSchema,
  proveedorSchema,
  anulacionOrdenCompraSchema,
  datosOrdenCompraSchema,
  emisionOrdenCompraSchema,
  ordenCompraSchema,
  anulacionRecepcionSchema,
  datosRecepcionSchema,
  recepcionSchema,
  respuestaProveedoresSchema,
  type ProveedorResumen,
  type ClienteResumen,
  type PrecioSugerido,
  type ProductoResumen,
  ESTADOS_CON_PRECIO_DE_REFERENCIA,
  datosSolicitudSchema,
  ganarSolicitudSchema,
  perderSolicitudSchema,
  proformaSolicitudSchema,
  respuestaDisponibleSchema,
  respuestaProformasSchema,
  seguimientoSolicitudSchema,
  solicitudSchema,
  type ProformaResumen,
  type RespuestaDisponible,
} from '@lotiva/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { llamarApi, mensajeDeError, type RespuestaApi } from '../lib/api';
import { supabaseServidor } from '../lib/supabase/servidor';

export async function cerrarSesion(): Promise<void> {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  redirect('/iniciar-sesion');
}

export interface EstadoAccion {
  tipo: 'inicial' | 'error' | 'exito';
  mensaje: string;
}

export async function cambiarEmpresa(
  _previo: EstadoAccion,
  datos: FormData,
): Promise<EstadoAccion> {
  const { estado, cuerpo } = await llamarApi('/sesion/empresa-activa', {
    metodo: 'PUT',
    cuerpo: { empresaId: datos.get('empresaId') },
  });
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(cuerpo) };
  // El menú y la barra superior muestran la empresa: se recargan todas las pantallas.
  revalidatePath('/', 'layout');
  return { tipo: 'exito', mensaje: '' };
}

/** Quita los errores de Zod a una sola frase, para el aviso del formulario. */
function errorDeValidacion(error: z.ZodError): EstadoAccion {
  return { tipo: 'error', mensaje: error.issues.map((problema) => problema.message).join('. ') };
}

const idSchema = z.uuid({ error: 'Identificador no válido' });

// Los formularios ya validan con los mismos esquemas, pero una acción del servidor
// se puede llamar directo: aquí se vuelve a validar, y la API valida otra vez.

export async function invitar(datos: unknown): Promise<EstadoAccion> {
  const validacion = invitacionSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const { estado, cuerpo } = await llamarApi('/invitaciones', {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(cuerpo) };
  const { cuentaNueva } = respuestaInvitacionSchema.parse(cuerpo);
  revalidatePath('/usuarios');
  return {
    tipo: 'exito',
    mensaje: cuentaNueva
      ? `Invitación enviada a ${validacion.data.correo}. El enlace vence en 24 horas.`
      : `${validacion.data.correo} ya tenía cuenta: se agregó a esta empresa.`,
  };
}

/** Convierte la respuesta de la API en un aviso para la pantalla. */
function resultado(respuesta: RespuestaApi, exito: string, ruta: string): EstadoAccion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  revalidatePath(ruta);
  return { tipo: 'exito', mensaje: exito };
}

export async function cambiarRolMiembro(usuarioId: string, datos: unknown): Promise<EstadoAccion> {
  const id = idSchema.safeParse(usuarioId);
  const validacion = cambioRolSchema.safeParse(datos);
  if (!id.success) return errorDeValidacion(id.error);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/usuarios/${id.data}/rol`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultado(respuesta, 'Rol actualizado', '/usuarios');
}

export async function cambiarActivoMiembro(
  usuarioId: string,
  datos: unknown,
): Promise<EstadoAccion> {
  const id = idSchema.safeParse(usuarioId);
  const validacion = cambioActivoSchema.safeParse(datos);
  if (!id.success) return errorDeValidacion(id.error);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/usuarios/${id.data}/activo`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  const { activa } = validacion.data;
  return resultado(respuesta, activa ? 'Usuario reactivado' : 'Usuario desactivado', '/usuarios');
}

export async function guardarPermisos(rolId: string, datos: unknown): Promise<EstadoAccion> {
  const id = idSchema.safeParse(rolId);
  const validacion = cambioPermisosSchema.safeParse(datos);
  if (!id.success) return errorDeValidacion(id.error);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/roles/${id.data}/permisos`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultado(respuesta, 'Permisos guardados', '/roles');
}

export async function guardarEmpresa(datos: unknown): Promise<EstadoAccion> {
  const validacion = cambioEmpresaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/empresa', { metodo: 'PUT', cuerpo: validacion.data });
  // El nombre comercial se ve en el menú: se recargan todas las pantallas.
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Datos guardados', '/empresa');
}

export async function guardarConfiguracionProformas(datos: unknown): Promise<EstadoAccion> {
  const validacion = cambioConfiguracionProformasSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/proformas/configuracion', {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultado(respuesta, 'Configuración de proformas guardada', '/empresa');
}

export async function subirLogo(datos: FormData): Promise<EstadoAccion> {
  const archivo = datos.get('logo');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return { tipo: 'error', mensaje: 'Elige un archivo para el logo' };
  }
  if (archivo.size > LOGO_TAMANO_MAXIMO) {
    return { tipo: 'error', mensaje: 'El logo debe pesar como máximo 1 MB' };
  }
  const formulario = new FormData();
  formulario.append('logo', archivo, archivo.name);
  const respuesta = await llamarApi('/empresa/logo', { metodo: 'PUT', formulario });
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Logo guardado', '/empresa');
}

export async function quitarLogo(): Promise<EstadoAccion> {
  const respuesta = await llamarApi('/empresa/logo', { metodo: 'DELETE' });
  revalidatePath('/', 'layout');
  return resultado(respuesta, 'Logo quitado', '/empresa');
}

// Clientes ---------------------------------------------------------------------

export interface EstadoCliente extends EstadoAccion {
  /** Cliente guardado. */
  clienteId?: string;
  /** Si el documento ya estaba registrado: el cliente que ya existe. */
  duplicadoId?: string;
}

function resultadoCliente(respuesta: RespuestaApi, exito: string): EstadoCliente {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 409) {
    const duplicado = clienteDuplicadoSchema.safeParse(respuesta.cuerpo);
    if (duplicado.success) {
      return {
        tipo: 'error',
        mensaje: duplicado.data.message,
        duplicadoId: duplicado.data.clienteId,
      };
    }
  }
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const cliente = clienteSchema.parse(respuesta.cuerpo);
  revalidatePath('/clientes');
  revalidatePath(`/clientes/${cliente.id}`);
  return {
    tipo: 'exito',
    mensaje: exito.replace('{nombre}', cliente.nombre),
    clienteId: cliente.id,
  };
}

export async function crearCliente(datos: unknown): Promise<EstadoCliente> {
  const validacion = datosClienteSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/clientes', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoCliente(respuesta, 'Cliente registrado: {nombre}');
}

export async function editarCliente(clienteId: string, datos: unknown): Promise<EstadoCliente> {
  const id = idSchema.safeParse(clienteId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosClienteSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/clientes/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoCliente(respuesta, 'Cambios guardados: {nombre}');
}

export async function cambiarActivoCliente(
  clienteId: string,
  datos: unknown,
): Promise<EstadoCliente> {
  const id = idSchema.safeParse(clienteId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioActivoClienteSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/clientes/${id.data}/activo`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoCliente(
    respuesta,
    validacion.data.activo ? 'Cliente reactivado: {nombre}' : 'Cliente desactivado: {nombre}',
  );
}

// Productos --------------------------------------------------------------------

export interface EstadoProducto extends EstadoAccion {
  /** Producto guardado. */
  productoId?: string;
}

function resultadoProducto(respuesta: RespuestaApi, exito: string): EstadoProducto {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const producto = productoSchema.parse(respuesta.cuerpo);
  revalidatePath('/productos');
  revalidatePath(`/productos/${producto.id}`);
  return {
    tipo: 'exito',
    mensaje: exito.replace('{nombre}', `${producto.codigo} ${producto.nombre}`),
    productoId: producto.id,
  };
}

export async function crearProducto(datos: unknown): Promise<EstadoProducto> {
  const validacion = datosProductoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/productos', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoProducto(respuesta, 'Producto registrado: {nombre}');
}

export async function editarProducto(productoId: string, datos: unknown): Promise<EstadoProducto> {
  const id = idSchema.safeParse(productoId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosProductoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/productos/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoProducto(respuesta, 'Cambios guardados: {nombre}');
}

export async function cambiarActivoProducto(
  productoId: string,
  datos: unknown,
): Promise<EstadoProducto> {
  const id = idSchema.safeParse(productoId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioActivoProductoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/productos/${id.data}/activo`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoProducto(
    respuesta,
    validacion.data.activo ? 'Producto reactivado: {nombre}' : 'Producto desactivado: {nombre}',
  );
}

export async function cambiarPrecioLista(
  productoId: string,
  datos: unknown,
): Promise<EstadoProducto> {
  const id = idSchema.safeParse(productoId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioPrecioListaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/productos/${id.data}/precio-lista`, {
    metodo: 'PUT',
    // Sin precio, la API lo quita.
    cuerpo: validacion.data ?? { precio: '', moneda: 'PEN' },
  });
  return resultadoProducto(
    respuesta,
    validacion.data ? 'Precio de lista guardado: {nombre}' : 'Precio de lista quitado: {nombre}',
  );
}

// Categorías -------------------------------------------------------------------

function resultadoCategoria(respuesta: RespuestaApi, exito: string): EstadoAccion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const categoria = categoriaSchema.parse(respuesta.cuerpo);
  revalidatePath('/productos', 'layout');
  return { tipo: 'exito', mensaje: exito.replace('{nombre}', categoria.nombre) };
}

export async function crearCategoria(datos: unknown): Promise<EstadoAccion> {
  const validacion = datosCategoriaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/categorias', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoCategoria(respuesta, 'Categoría creada: {nombre}');
}

export async function renombrarCategoria(
  categoriaId: string,
  datos: unknown,
): Promise<EstadoAccion> {
  const id = idSchema.safeParse(categoriaId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosCategoriaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/categorias/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoCategoria(respuesta, 'Categoría guardada: {nombre}');
}

export async function cambiarActivaCategoria(
  categoriaId: string,
  datos: unknown,
): Promise<EstadoAccion> {
  const id = idSchema.safeParse(categoriaId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioActivaCategoriaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/categorias/${id.data}/activa`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoCategoria(
    respuesta,
    validacion.data.activa ? 'Categoría reactivada: {nombre}' : 'Categoría desactivada: {nombre}',
  );
}

// Importar desde Excel -----------------------------------------------------------

const tipoImportacionSchema = z.enum(TIPOS_IMPORTACION, { error: 'Tipo de importación no válido' });

/** Revisa que venga un archivo y lo pasa a la API tal cual. */
function archivoParaApi(datos: FormData): FormData | string {
  const archivo = datos.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) return 'Elige un archivo de Excel';
  if (archivo.size > IMPORTACION_TAMANO_MAXIMO) return 'El archivo debe pesar como máximo 5 MB';
  const formulario = new FormData();
  formulario.append('archivo', archivo, archivo.name);
  return formulario;
}

export type EstadoRevision =
  { tipo: 'error'; mensaje: string } | { tipo: 'exito'; vistaPrevia: VistaPreviaImportacion };

/** Muestra qué pasaría con cada fila. No guarda nada. */
export async function revisarImportacion(
  tipoImportacion: string,
  datos: FormData,
): Promise<EstadoRevision> {
  const tipo = tipoImportacionSchema.safeParse(tipoImportacion);
  if (!tipo.success) return { tipo: 'error', mensaje: 'Tipo de importación no válido' };
  const formulario = archivoParaApi(datos);
  if (typeof formulario === 'string') return { tipo: 'error', mensaje: formulario };
  const respuesta = await llamarApi(`/importaciones/${tipo.data}/vista-previa`, {
    metodo: 'POST',
    formulario,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  return { tipo: 'exito', vistaPrevia: vistaPreviaImportacionSchema.parse(respuesta.cuerpo) };
}

export type EstadoImportacion =
  { tipo: 'error'; mensaje: string } | { tipo: 'exito'; resultado: ResultadoImportacion };

/** Guarda todo o nada. La API vuelve a revisar el archivo antes de guardar. */
export async function confirmarImportacion(
  tipoImportacion: string,
  datos: FormData,
): Promise<EstadoImportacion> {
  const tipo = tipoImportacionSchema.safeParse(tipoImportacion);
  if (!tipo.success) return { tipo: 'error', mensaje: 'Tipo de importación no válido' };
  const huella = huellaSchema.safeParse(datos.get('huella'));
  if (!huella.success)
    return { tipo: 'error', mensaje: 'Vuelve a revisar el archivo antes de importarlo' };
  const formulario = archivoParaApi(datos);
  if (typeof formulario === 'string') return { tipo: 'error', mensaje: formulario };
  formulario.append('huella', huella.data);
  const respuesta = await llamarApi(`/importaciones/${tipo.data}/confirmar`, {
    metodo: 'POST',
    formulario,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  revalidatePath(`/${tipo.data}`);
  return { tipo: 'exito', resultado: resultadoImportacionSchema.parse(respuesta.cuerpo) };
}

// Proformas --------------------------------------------------------------------

export type EstadoBusqueda<T> =
  { tipo: 'error'; mensaje: string } | { tipo: 'exito'; elementos: T[] };

const textoBusquedaSchema = z.string().trim().max(100, 'Búsqueda demasiado larga');

/** Clientes activos para elegir en una proforma (los primeros que coinciden). */
export async function buscarClientesParaProforma(
  texto: string,
): Promise<EstadoBusqueda<ClienteResumen>> {
  const busqueda = textoBusquedaSchema.safeParse(texto);
  if (!busqueda.success)
    return { tipo: 'error', mensaje: errorDeValidacion(busqueda.error).mensaje };
  const consulta = new URLSearchParams({ estado: 'activos' });
  if (busqueda.data) consulta.set('busqueda', busqueda.data);
  const respuesta = await llamarApi(`/clientes?${consulta.toString()}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', elementos: respuestaClientesSchema.parse(respuesta.cuerpo).elementos };
}

/** Productos activos para agregar a una proforma (los primeros que coinciden). */
export async function buscarProductosParaProforma(
  texto: string,
): Promise<EstadoBusqueda<ProductoResumen>> {
  const busqueda = textoBusquedaSchema.safeParse(texto);
  if (!busqueda.success)
    return { tipo: 'error', mensaje: errorDeValidacion(busqueda.error).mensaje };
  const consulta = new URLSearchParams({ estado: 'activos' });
  if (busqueda.data) consulta.set('busqueda', busqueda.data);
  const respuesta = await llamarApi(`/productos?${consulta.toString()}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', elementos: respuestaProductosSchema.parse(respuesta.cuerpo).elementos };
}

/** Precio que se propone para un producto, según el cliente y la moneda. */
export async function pedirPrecioSugerido(
  datos: unknown,
): Promise<{ tipo: 'error'; mensaje: string } | { tipo: 'exito'; sugerido: PrecioSugerido }> {
  const validacion = consultaPrecioSugeridoSchema.safeParse(datos);
  if (!validacion.success)
    return { tipo: 'error', mensaje: errorDeValidacion(validacion.error).mensaje };
  const respuesta = await llamarApi(
    `/proformas/precio-sugerido?${new URLSearchParams(validacion.data).toString()}`,
  );
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', sugerido: precioSugeridoSchema.parse(respuesta.cuerpo) };
}

export interface EstadoProforma extends EstadoAccion {
  /** Proforma guardada. */
  proformaId?: string;
}

function resultadoProforma(respuesta: RespuestaApi, exito: string): EstadoProforma {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const proforma = proformaSchema.parse(respuesta.cuerpo);
  revalidatePath('/proformas', 'layout');
  return {
    tipo: 'exito',
    mensaje: exito.replace('{numero}', proforma.numero),
    proformaId: proforma.id,
  };
}

export async function crearProforma(datos: unknown): Promise<EstadoProforma> {
  const validacion = datosProformaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/proformas', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoProforma(respuesta, 'Proforma guardada: {numero}');
}

export async function editarProforma(proformaId: string, datos: unknown): Promise<EstadoProforma> {
  const id = idSchema.safeParse(proformaId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosProformaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/proformas/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoProforma(respuesta, 'Cambios guardados: {numero}');
}

/** Emitir o anular. La API revisa permisos y estado. */
async function cambiarEstadoProforma(
  proformaId: string,
  accion: 'emitir' | 'anular' | 'aprobar-descuento',
  cuerpo: unknown,
  exito: string,
): Promise<EstadoProforma> {
  const id = idSchema.safeParse(proformaId);
  if (!id.success) return errorDeValidacion(id.error);
  const respuesta = await llamarApi(`/proformas/${id.data}/${accion}`, {
    metodo: 'POST',
    cuerpo,
  });
  return resultadoProforma(respuesta, exito);
}

export async function emitirProforma(proformaId: string, datos: unknown): Promise<EstadoProforma> {
  const validacion = emisionProformaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  return cambiarEstadoProforma(proformaId, 'emitir', validacion.data, 'Proforma emitida: {numero}');
}

/** Descuento sobre el tope: lo aprueba el Encargado o el Administrador. */
export async function aprobarDescuento(
  proformaId: string,
  datos: unknown,
): Promise<EstadoProforma> {
  const validacion = aprobacionDescuentoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const resultado = await cambiarEstadoProforma(
    proformaId,
    'aprobar-descuento',
    validacion.data,
    'Descuento aprobado: {numero}',
  );
  revalidatePath('/avisos');
  return resultado;
}

export async function anularProforma(proformaId: string, datos: unknown): Promise<EstadoProforma> {
  const validacion = anulacionProformaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  return cambiarEstadoProforma(proformaId, 'anular', validacion.data, 'Proforma anulada: {numero}');
}

// Almacenes ----------------------------------------------------------------------

function resultadoAlmacen(respuesta: RespuestaApi, exito: string): EstadoAccion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const almacen = almacenSchema.parse(respuesta.cuerpo);
  revalidatePath('/empresa/almacenes');
  return { tipo: 'exito', mensaje: exito.replace('{nombre}', almacen.nombre) };
}

export async function crearAlmacen(datos: unknown): Promise<EstadoAccion> {
  const validacion = datosAlmacenSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/almacenes', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoAlmacen(respuesta, 'Almacén creado: {nombre}');
}

export async function editarAlmacen(almacenId: string, datos: unknown): Promise<EstadoAccion> {
  const id = idSchema.safeParse(almacenId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosAlmacenSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/almacenes/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoAlmacen(respuesta, 'Almacén guardado: {nombre}');
}

export async function cambiarActivoAlmacen(
  almacenId: string,
  datos: unknown,
): Promise<EstadoAccion> {
  const id = idSchema.safeParse(almacenId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioActivoAlmacenSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/almacenes/${id.data}/activo`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoAlmacen(
    respuesta,
    validacion.data.activo ? 'Almacén reactivado: {nombre}' : 'Almacén desactivado: {nombre}',
  );
}

// Proveedores ----------------------------------------------------------------------

export interface EstadoProveedor extends EstadoAccion {
  /** Proveedor guardado. */
  proveedorId?: string;
  /** Si el documento ya estaba registrado: el proveedor que ya existe. */
  duplicadoId?: string;
}

function resultadoProveedor(respuesta: RespuestaApi, exito: string): EstadoProveedor {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 409) {
    const duplicado = proveedorDuplicadoSchema.safeParse(respuesta.cuerpo);
    if (duplicado.success) {
      return {
        tipo: 'error',
        mensaje: duplicado.data.message,
        duplicadoId: duplicado.data.proveedorId,
      };
    }
  }
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const proveedor = proveedorSchema.parse(respuesta.cuerpo);
  revalidatePath('/proveedores');
  revalidatePath(`/proveedores/${proveedor.id}`);
  return {
    tipo: 'exito',
    mensaje: exito.replace('{nombre}', proveedor.nombre),
    proveedorId: proveedor.id,
  };
}

export async function crearProveedor(datos: unknown): Promise<EstadoProveedor> {
  const validacion = datosProveedorSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/proveedores', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoProveedor(respuesta, 'Proveedor registrado: {nombre}');
}

export async function editarProveedor(
  proveedorId: string,
  datos: unknown,
): Promise<EstadoProveedor> {
  const id = idSchema.safeParse(proveedorId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosProveedorSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/proveedores/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoProveedor(respuesta, 'Cambios guardados: {nombre}');
}

export async function cambiarActivoProveedor(
  proveedorId: string,
  datos: unknown,
): Promise<EstadoProveedor> {
  const id = idSchema.safeParse(proveedorId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = cambioActivoProveedorSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/proveedores/${id.data}/activo`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoProveedor(
    respuesta,
    validacion.data.activo ? 'Proveedor reactivado: {nombre}' : 'Proveedor desactivado: {nombre}',
  );
}

// Órdenes de compra ----------------------------------------------------------------

/** Proveedores activos para elegir en una orden de compra (los primeros que coinciden). */
export async function buscarProveedoresParaOrden(
  texto: string,
): Promise<EstadoBusqueda<ProveedorResumen>> {
  const busqueda = textoBusquedaSchema.safeParse(texto);
  if (!busqueda.success)
    return { tipo: 'error', mensaje: errorDeValidacion(busqueda.error).mensaje };
  const consulta = new URLSearchParams({ estado: 'activos' });
  if (busqueda.data) consulta.set('busqueda', busqueda.data);
  const respuesta = await llamarApi(`/proveedores?${consulta.toString()}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', elementos: respuestaProveedoresSchema.parse(respuesta.cuerpo).elementos };
}

export interface EstadoOrdenCompra extends EstadoAccion {
  /** Orden guardada. */
  ordenId?: string;
}

function resultadoOrdenCompra(respuesta: RespuestaApi, exito: string): EstadoOrdenCompra {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const orden = ordenCompraSchema.parse(respuesta.cuerpo);
  revalidatePath('/ordenes-compra', 'layout');
  return { tipo: 'exito', mensaje: exito.replace('{numero}', orden.numero), ordenId: orden.id };
}

export async function crearOrdenCompra(datos: unknown): Promise<EstadoOrdenCompra> {
  const validacion = datosOrdenCompraSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/ordenes-compra', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoOrdenCompra(respuesta, 'Orden de compra guardada: {numero}');
}

export async function editarOrdenCompra(
  ordenId: string,
  datos: unknown,
): Promise<EstadoOrdenCompra> {
  const id = idSchema.safeParse(ordenId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = datosOrdenCompraSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/ordenes-compra/${id.data}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoOrdenCompra(respuesta, 'Cambios guardados: {numero}');
}

async function cambiarEstadoOrdenCompra(
  ordenId: string,
  accion: 'emitir' | 'anular',
  cuerpo: unknown,
  exito: string,
): Promise<EstadoOrdenCompra> {
  const id = idSchema.safeParse(ordenId);
  if (!id.success) return errorDeValidacion(id.error);
  const respuesta = await llamarApi(`/ordenes-compra/${id.data}/${accion}`, {
    metodo: 'POST',
    cuerpo,
  });
  return resultadoOrdenCompra(respuesta, exito);
}

export async function emitirOrdenCompra(
  ordenId: string,
  datos: unknown,
): Promise<EstadoOrdenCompra> {
  const validacion = emisionOrdenCompraSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  return cambiarEstadoOrdenCompra(ordenId, 'emitir', validacion.data, 'Orden emitida: {numero}');
}

export async function anularOrdenCompra(
  ordenId: string,
  datos: unknown,
): Promise<EstadoOrdenCompra> {
  const validacion = anulacionOrdenCompraSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  return cambiarEstadoOrdenCompra(ordenId, 'anular', validacion.data, 'Orden anulada: {numero}');
}

export interface EstadoRecepcion extends EstadoAccion {
  /** Recepción registrada o anulada. */
  recepcionId?: string;
}

function resultadoRecepcion(respuesta: RespuestaApi, exito: string): EstadoRecepcion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const recepcion = recepcionSchema.parse(respuesta.cuerpo);
  revalidatePath('/recepciones', 'layout');
  revalidatePath('/ordenes-compra', 'layout');
  return {
    tipo: 'exito',
    mensaje: exito.replace('{numero}', recepcion.numero),
    recepcionId: recepcion.id,
  };
}

export async function crearRecepcion(datos: unknown): Promise<EstadoRecepcion> {
  const validacion = datosRecepcionSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/recepciones', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoRecepcion(respuesta, 'Recepción registrada: {numero}');
}

export async function anularRecepcion(
  recepcionId: string,
  datos: unknown,
): Promise<EstadoRecepcion> {
  const id = idSchema.safeParse(recepcionId);
  if (!id.success) return errorDeValidacion(id.error);
  const validacion = anulacionRecepcionSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/recepciones/${id.data}/anular`, {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  return resultadoRecepcion(respuesta, 'Recepción anulada: {numero}');
}

export interface EstadoAjuste extends EstadoAccion {
  ajusteId?: string;
}

export async function crearAjuste(datos: unknown): Promise<EstadoAjuste> {
  const validacion = datosAjusteSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/ajustes', { metodo: 'POST', cuerpo: validacion.data });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const ajuste = ajusteSchema.parse(respuesta.cuerpo);
  revalidatePath('/ajustes', 'layout');
  return { tipo: 'exito', mensaje: `Ajuste registrado: ${ajuste.numero}`, ajusteId: ajuste.id };
}

/** Lotes con stock de un producto en un almacén, para elegir de cuáles sacar. */
export async function pedirLotesDisponibles(
  datos: unknown,
): Promise<{ tipo: 'error'; mensaje: string } | ({ tipo: 'exito' } & RespuestaLotesDisponibles)> {
  const validacion = consultaLotesDisponiblesSchema.safeParse(datos);
  if (!validacion.success)
    return { tipo: 'error', mensaje: errorDeValidacion(validacion.error).mensaje };
  const respuesta = await llamarApi(
    `/ajustes/lotes?${new URLSearchParams(validacion.data).toString()}`,
  );
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', ...respuestaLotesDisponiblesSchema.parse(respuesta.cuerpo) };
}

export interface EstadoTransferencia extends EstadoAccion {
  transferenciaId?: string;
}

export async function crearTransferencia(datos: unknown): Promise<EstadoTransferencia> {
  const validacion = datosTransferenciaSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/transferencias', {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const transferencia = transferenciaSchema.parse(respuesta.cuerpo);
  revalidatePath('/transferencias', 'layout');
  return {
    tipo: 'exito',
    mensaje: `Transferencia registrada: ${transferencia.numero}`,
    transferenciaId: transferencia.id,
  };
}

export interface EstadoFraccionamiento extends EstadoAccion {
  fraccionamientoId?: string;
}

export async function crearFraccionamiento(datos: unknown): Promise<EstadoFraccionamiento> {
  const validacion = datosFraccionamientoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/fraccionamientos', {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const fraccionamiento = fraccionamientoSchema.parse(respuesta.cuerpo);
  revalidatePath('/fraccionamientos', 'layout');
  return {
    tipo: 'exito',
    mensaje: `Fraccionamiento registrado: ${fraccionamiento.numero}`,
    fraccionamientoId: fraccionamiento.id,
  };
}

/** Presentaciones de un producto, para elegir con cuál se arman los envases. */
export async function pedirPresentaciones(
  productoId: string,
): Promise<
  { tipo: 'error'; mensaje: string } | { tipo: 'exito'; presentaciones: Producto['presentaciones'] }
> {
  if (!/^[0-9a-f-]{36}$/i.test(productoId)) return { tipo: 'error', mensaje: 'Producto no válido' };
  const respuesta = await llamarApi(`/productos/${productoId}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return { tipo: 'exito', presentaciones: productoSchema.parse(respuesta.cuerpo).presentaciones };
}

// Pedidos ------------------------------------------------------------------------

export interface EstadoPedido extends EstadoAccion {
  pedidoId?: string;
}

/** Crea el pedido de una proforma emitida. Todavía no reserva stock. */
export async function crearPedido(datos: unknown): Promise<EstadoPedido> {
  const validacion = datosPedidoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/pedidos', { metodo: 'POST', cuerpo: validacion.data });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 201) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const pedido = pedidoSchema.parse(respuesta.cuerpo);
  revalidatePath('/pedidos', 'layout');
  revalidatePath('/proformas', 'layout');
  return { tipo: 'exito', mensaje: `Pedido creado: ${pedido.numero}`, pedidoId: pedido.id };
}

async function cambiarEstadoPedido(
  pedidoId: string,
  accion: 'aprobar' | 'anular',
  cuerpo: unknown,
  exito: string,
): Promise<EstadoAccion> {
  if (!/^[0-9a-f-]{36}$/i.test(pedidoId)) return { tipo: 'error', mensaje: 'Pedido no válido' };
  const respuesta = await llamarApi(`/pedidos/${pedidoId}/${accion}`, { metodo: 'POST', cuerpo });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const pedido = pedidoSchema.parse(respuesta.cuerpo);
  revalidatePath('/pedidos', 'layout');
  revalidatePath('/proformas', 'layout');
  return { tipo: 'exito', mensaje: exito.replace('{numero}', pedido.numero) };
}

/** Aprueba el pedido y reserva su stock en el almacén. */
export async function aprobarPedido(pedidoId: string): Promise<EstadoAccion> {
  return cambiarEstadoPedido(
    pedidoId,
    'aprobar',
    {},
    'Pedido aprobado: {numero}. Su stock quedó reservado.',
  );
}

export async function anularPedido(pedidoId: string, datos: unknown): Promise<EstadoAccion> {
  const validacion = anulacionPedidoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  return cambiarEstadoPedido(pedidoId, 'anular', validacion.data, 'Pedido anulado: {numero}');
}

// Despachos (paso 5b): preparar, corregir, anular y despachar ---------------------------

export interface EstadoDespacho extends EstadoAccion {
  despachoId?: string;
}

const ID_DESPACHO = /^[0-9a-f-]{36}$/i;

function resultadoDespacho(
  respuesta: RespuestaApi,
  esperado: number,
  exito: string,
): EstadoDespacho {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== esperado) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const despacho = despachoSchema.parse(respuesta.cuerpo);
  revalidatePath('/pedidos', 'layout');
  revalidatePath('/despachos', 'layout');
  revalidatePath('/inventario', 'layout');
  return {
    tipo: 'exito',
    mensaje: exito.replace('{numero}', despacho.numero),
    despachoId: despacho.id,
  };
}

/** Paso 1: guarda lotes y cantidades. No sale del stock; sigue reservado. */
export async function prepararDespacho(datos: unknown): Promise<EstadoDespacho> {
  const validacion = datosDespachoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/despachos', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoDespacho(respuesta, 201, 'Despacho preparado: {numero}');
}

export async function corregirDespacho(
  despachoId: string,
  datos: unknown,
): Promise<EstadoDespacho> {
  if (!ID_DESPACHO.test(despachoId)) return { tipo: 'error', mensaje: 'Despacho no válido' };
  const validacion = correccionDespachoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/despachos/${despachoId}`, {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  return resultadoDespacho(respuesta, 200, 'Despacho corregido: {numero}');
}

export async function anularDespacho(despachoId: string, datos: unknown): Promise<EstadoDespacho> {
  if (!ID_DESPACHO.test(despachoId)) return { tipo: 'error', mensaje: 'Despacho no válido' };
  const validacion = anulacionDespachoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/despachos/${despachoId}/anular`, {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  return resultadoDespacho(respuesta, 200, 'Despacho anulado: {numero}');
}

/** Paso 2: sale del stock y queda en el kardex. */
export async function despacharDespacho(despachoId: string): Promise<EstadoDespacho> {
  if (!ID_DESPACHO.test(despachoId)) return { tipo: 'error', mensaje: 'Despacho no válido' };
  const respuesta = await llamarApi(`/despachos/${despachoId}/despachar`, { metodo: 'POST' });
  return resultadoDespacho(respuesta, 200, 'Despachado: {numero}. Salió del almacén.');
}

/** Opción de la empresa: todo ingreso de stock pide vencimiento. */
export async function cambiarOpcionesInventario(datos: unknown): Promise<EstadoAccion> {
  const validacion = opcionesInventarioSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/empresa/inventario', {
    metodo: 'PUT',
    cuerpo: validacion.data,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  const { vencimientoObligatorio } = datosEmpresaSchema.parse(respuesta.cuerpo);
  revalidatePath('/empresa');
  return {
    tipo: 'exito',
    mensaje: vencimientoObligatorio
      ? 'Desde ahora, todo ingreso de stock pide vencimiento'
      : 'El vencimiento vuelve a ser opcional',
  };
}

// Solicitudes y seguimiento (etapa 3a) ----------------------------------------------

function resultadoSolicitud(respuesta: RespuestaApi, exito: string): EstadoAccion {
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200 && respuesta.estado !== 201) {
    return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  }
  const solicitud = solicitudSchema.parse(respuesta.cuerpo);
  revalidatePath('/solicitudes');
  return { tipo: 'exito', mensaje: exito.replace('{cliente}', solicitud.cliente.nombre) };
}

export async function crearSolicitud(datos: unknown): Promise<EstadoAccion> {
  const validacion = datosSolicitudSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/solicitudes', { metodo: 'POST', cuerpo: validacion.data });
  return resultadoSolicitud(respuesta, 'Solicitud registrada: {cliente}');
}

const ACCIONES_SOLICITUD = {
  seguimiento: [seguimientoSolicitudSchema, 'Próxima acción guardada: {cliente}'],
  proforma: [proformaSolicitudSchema, 'Proforma marcada como enviada: {cliente}'],
  ganar: [ganarSolicitudSchema, 'Solicitud ganada: {cliente}'],
  perder: [perderSolicitudSchema, 'Solicitud perdida: {cliente}'],
} as const;

/** Reprogramar, marcar la proforma enviada, ganar o perder. La API revisa permisos y estado. */
export async function cambiarSolicitud(
  solicitudId: string,
  accion: keyof typeof ACCIONES_SOLICITUD,
  datos: unknown,
): Promise<EstadoAccion> {
  const id = idSchema.safeParse(solicitudId);
  if (!id.success) return errorDeValidacion(id.error);
  const [esquema, exito] = ACCIONES_SOLICITUD[accion];
  const validacion = esquema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi(`/solicitudes/${id.data}/${accion}`, {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  return resultadoSolicitud(respuesta, exito);
}

/** Proformas emitidas más recientes de un cliente, para marcar cuál se le envió. */
export async function buscarProformasEmitidas(
  numeroDocumento: string,
): Promise<EstadoBusqueda<ProformaResumen>> {
  const busqueda = textoBusquedaSchema.safeParse(numeroDocumento);
  if (!busqueda.success)
    return { tipo: 'error', mensaje: errorDeValidacion(busqueda.error).mensaje };
  const respuesta = await llamarApi(
    `/proformas?${new URLSearchParams({ busqueda: busqueda.data }).toString()}`,
  );
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  return {
    tipo: 'exito',
    elementos: respuestaProformasSchema
      .parse(respuesta.cuerpo)
      .elementos.filter((p) => ESTADOS_CON_PRECIO_DE_REFERENCIA.includes(p.estado)),
  };
}

/** Borrador nuevo con los productos de otra proforma y el último precio del cliente. */
export async function duplicarProforma(proformaId: string): Promise<EstadoProforma> {
  const id = idSchema.safeParse(proformaId);
  if (!id.success) return errorDeValidacion(id.error);
  const respuesta = await llamarApi(`/proformas/${id.data}/duplicar`, { metodo: 'POST' });
  return resultadoProforma(respuesta, 'Copia guardada como borrador: {numero}');
}

/** Stock disponible para vender, por producto (informativo: la proforma no reserva). */
export async function pedirDisponible(productoIds: string[]): Promise<RespuestaDisponible | null> {
  const ids = z.array(idSchema).min(1).max(1000).safeParse(productoIds);
  if (!ids.success) return null;
  const respuesta = await llamarApi(
    `/inventario/disponible?${new URLSearchParams({ productoIds: ids.data.join(',') }).toString()}`,
  );
  if (respuesta.estado !== 200) return null;
  return respuestaDisponibleSchema.parse(respuesta.cuerpo);
}

// Ventas y avisos (etapa 3b) -------------------------------------------------------

/** Tope de descuento y días de los avisos. */
export async function cambiarOpcionesVentas(datos: unknown): Promise<EstadoAccion> {
  const validacion = cambioOpcionesVentasSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/empresa/ventas', { metodo: 'PUT', cuerpo: validacion.data });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 200) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  revalidatePath('/empresa');
  return { tipo: 'exito', mensaje: 'Opciones de ventas guardadas' };
}

/** Marca un aviso propio como atendido: no vuelve a salir. */
export async function marcarAvisoAtendido(datos: unknown): Promise<EstadoAccion> {
  const validacion = atencionAvisoSchema.safeParse(datos);
  if (!validacion.success) return errorDeValidacion(validacion.error);
  const respuesta = await llamarApi('/avisos/atendido', {
    metodo: 'POST',
    cuerpo: validacion.data,
  });
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado !== 204) return { tipo: 'error', mensaje: mensajeDeError(respuesta.cuerpo) };
  revalidatePath('/avisos');
  revalidatePath('/', 'layout');
  return { tipo: 'exito', mensaje: 'Aviso marcado como atendido' };
}
