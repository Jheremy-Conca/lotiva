import {
  UNIDADES,
  datosProductoSchema,
  nombreComparable,
  type DatosProducto,
  type FilaImportacion,
  type Producto,
  type Unidad,
} from '@lotiva/shared';
import { fotoAuditoria } from '../productos/productos.service.js';
import type { FilaLeida } from './lectura.js';

export interface CategoriaExistente {
  id: string;
  nombre: string;
  activa: boolean;
}

/** Categoría del producto: una que ya existe, una que se creará o ninguna. */
export type CategoriaPlan = { id: string; nombre: string } | { nueva: string } | null;

export type OperacionProducto =
  | {
      tipo: 'crear';
      fila: number;
      datos: DatosProducto;
      categoria: CategoriaPlan;
    }
  | {
      tipo: 'editar';
      fila: number;
      datos: DatosProducto;
      categoria: CategoriaPlan;
      actual: Producto;
      cambiaPresentaciones: boolean;
    };

export interface AnalisisProductos {
  filas: FilaImportacion[];
  operaciones: OperacionProducto[];
  /** Nombres de las categorías que se crearán, sin repetir. */
  categoriasNuevas: string[];
}

const ETIQUETAS_CAMBIOS: Readonly<Record<keyof ReturnType<typeof fotoAuditoria>, string>> = {
  codigo: 'Código',
  nombre: 'Nombre',
  categoria: 'Categoría',
  unidadBase: 'Unidad base',
  presentaciones: 'Presentaciones',
};

/** Clave de una categoría: la base de datos no deja dos con el mismo nombre en minúsculas. */
export function claveCategoria(nombre: string): string {
  return nombre.trim().toLowerCase();
}

function leerUnidad(texto: string): Unidad | null {
  const minusculas = texto.trim().toLowerCase();
  if (minusculas === 'unidades') return 'unidad';
  return UNIDADES.find((unidad) => unidad.toLowerCase() === minusculas) ?? null;
}

const UNIDAD_NO_VALIDA = 'usa g, kg, ml, L o unidad';

/**
 * Lee "Balde: 20 kg; Sobre: 70 g". Devuelve las presentaciones o los errores.
 * La cantidad acepta coma o punto decimal.
 */
export function leerPresentaciones(
  texto: string,
):
  | { presentaciones: { nombre: string; cantidad: string; unidad: string }[] }
  | { errores: string[] } {
  const presentaciones: { nombre: string; cantidad: string; unidad: string }[] = [];
  const errores: string[] = [];
  for (const parte of texto.split(/[;\n]/)) {
    const trozo = parte.trim();
    if (trozo === '') continue;
    const partes = /^(.+?)\s*:\s*(\d+(?:[.,]\d+)?)\s*([\p{L}]+)$/u.exec(trozo);
    if (!partes) {
      errores.push(`No se entiende la presentación "${trozo}". Escríbela así: Balde: 20 kg`);
      continue;
    }
    const [, nombre = '', cantidad = '', unidadTexto = ''] = partes;
    const unidad = leerUnidad(unidadTexto);
    if (!unidad) {
      errores.push(`Unidad no válida en "${trozo}": ${UNIDAD_NO_VALIDA}`);
      continue;
    }
    presentaciones.push({ nombre, cantidad, unidad });
  }
  return errores.length > 0 ? { errores } : { presentaciones };
}

function texto(valor: string | null): string {
  return valor === null || valor === '' ? '(vacío)' : valor;
}

/**
 * Revisa cada fila del Excel de productos. Una fila sin código es un producto
 * nuevo; con el código del sistema, actualiza ese producto. En un producto que
 * ya existe, las celdas vacías no cambian nada. Avisa si un producto nuevo se
 * llama casi igual que otro (sin contar mayúsculas, tildes ni signos).
 */
export function analizarProductos(
  leidas: FilaLeida<'productos'>[],
  existentes: ReadonlyMap<string, Producto>,
  categorias: ReadonlyMap<string, CategoriaExistente>,
  nombresExistentes: readonly { codigo: string; nombre: string }[],
): AnalisisProductos {
  const filasPorCodigo = new Map<string, number[]>();
  for (const leida of leidas) {
    const codigo = leida.celdas.codigo?.texto.toUpperCase();
    if (codigo) filasPorCodigo.set(codigo, [...(filasPorCodigo.get(codigo) ?? []), leida.numero]);
  }
  const parecidosExistentes = new Map<string, { codigo: string; nombre: string }>();
  for (const producto of nombresExistentes) {
    const clave = nombreComparable(producto.nombre);
    if (!parecidosExistentes.has(clave)) parecidosExistentes.set(clave, producto);
  }
  const parecidosArchivo = new Map<string, number>();

  const filas: FilaImportacion[] = [];
  const operaciones: OperacionProducto[] = [];
  const categoriasNuevas = new Map<string, string>();

  for (const leida of leidas) {
    const { celdas } = leida;
    const errores: string[] = [];
    const avisos: string[] = [];
    const codigo = celdas.codigo?.texto.toUpperCase() ?? null;
    const resultado = (estado: FilaImportacion['estado'], cambios: string[] = []) => {
      filas.push({
        fila: leida.numero,
        estado,
        clave: codigo,
        nombre: celdas.nombre?.texto ?? null,
        errores,
        avisos,
        cambios,
      });
    };

    const actual = codigo ? existentes.get(codigo) : undefined;
    if (codigo && !actual) errores.push(`No existe el producto ${codigo} en esta empresa`);
    const repetidas = codigo ? (filasPorCodigo.get(codigo) ?? []) : [];
    if (repetidas.length > 1) {
      const otras = repetidas.filter((n) => n !== leida.numero).map(String);
      errores.push(`El código se repite en la fila ${otras.join(', ')}`);
    }

    // Categoría
    let categoria: CategoriaPlan = actual?.categoria ?? null;
    if (celdas.categoria) {
      const nombre = celdas.categoria.texto;
      const existente = categorias.get(claveCategoria(nombre));
      if (existente && !existente.activa) {
        errores.push(`La categoría ${existente.nombre} está desactivada`);
      } else if (existente) {
        categoria = { id: existente.id, nombre: existente.nombre };
      } else if (nombre.length > 80) {
        errores.push('El nombre de la categoría es demasiado largo');
      } else {
        categoria = { nueva: nombre };
        avisos.push(`Se creará la categoría ${nombre}`);
      }
    }

    // Unidad base
    let unidadBase: string | null = actual?.unidadBase ?? null;
    if (celdas.unidadBase) {
      unidadBase = leerUnidad(celdas.unidadBase.texto);
      if (!unidadBase) errores.push(`Unidad base no válida: ${UNIDAD_NO_VALIDA}`);
    } else if (!codigo) {
      errores.push('Falta la unidad base');
    }

    // Presentaciones
    let presentaciones: { nombre: string; cantidad: string; unidad: string }[] =
      actual?.presentaciones.map(({ nombre, cantidad, unidad }) => ({
        nombre,
        cantidad,
        unidad,
      })) ?? [];
    if (celdas.presentaciones) {
      const leido = leerPresentaciones(celdas.presentaciones.texto);
      if ('errores' in leido) errores.push(...leido.errores);
      else presentaciones = leido.presentaciones;
    }

    const validado = datosProductoSchema.safeParse({
      nombre: celdas.nombre?.texto ?? '',
      categoriaId: '',
      unidadBase: unidadBase ?? '',
      presentaciones,
    });
    if (!validado.success) {
      for (const problema of validado.error.issues) {
        const [campo, indice] = problema.path;
        if (campo === 'unidadBase') continue; // ya tiene su propio mensaje
        if (campo === 'presentaciones' && typeof indice === 'number') {
          const nombre = presentaciones[indice]?.nombre ?? '';
          errores.push(`Presentación ${nombre}: ${problema.message}`);
        } else {
          errores.push(problema.message);
        }
      }
    }
    if (errores.length > 0 || !validado.success) {
      resultado('error');
      continue;
    }

    const datos: DatosProducto = {
      ...validado.data,
      categoriaId: categoria && 'id' in categoria ? categoria.id : null,
    };
    if (categoria && 'nueva' in categoria) {
      const clave = claveCategoria(categoria.nueva);
      if (!categoriasNuevas.has(clave)) categoriasNuevas.set(clave, categoria.nueva);
    }

    if (!actual) {
      const clave = nombreComparable(datos.nombre);
      const parecido = parecidosExistentes.get(clave);
      if (parecido) avisos.push(`Se parece a ${parecido.codigo} ${parecido.nombre}, que ya existe`);
      const filaParecida = parecidosArchivo.get(clave);
      if (filaParecida !== undefined) {
        avisos.push(`Se parece al producto de la fila ${String(filaParecida)}`);
      } else {
        parecidosArchivo.set(clave, leida.numero);
      }
      operaciones.push({ tipo: 'crear', fila: leida.numero, datos, categoria });
      resultado('nuevo');
      continue;
    }

    if (!actual.activo) avisos.push('El producto está desactivado: se actualiza igual');
    if (actual.precioLista && actual.unidadBase !== datos.unidadBase) {
      avisos.push('Cambia la unidad base: se quitará el precio de lista');
    }
    const antes = fotoAuditoria(actual);
    const ahora = fotoAuditoria({
      ...actual,
      nombre: datos.nombre,
      unidadBase: datos.unidadBase,
      categoria:
        categoria === null
          ? null
          : { id: '', nombre: 'id' in categoria ? categoria.nombre : categoria.nueva },
      presentaciones: datos.presentaciones.map((p) => ({ ...p, id: '', cantidadBase: '' })),
    });
    const cambios: string[] = [];
    for (const clave of Object.keys(antes) as (keyof typeof antes)[]) {
      if (antes[clave] === ahora[clave]) continue;
      cambios.push(`${ETIQUETAS_CAMBIOS[clave]}: ${texto(antes[clave])} → ${texto(ahora[clave])}`);
    }
    if (cambios.length === 0) {
      resultado('sin_cambios');
      continue;
    }
    operaciones.push({
      tipo: 'editar',
      fila: leida.numero,
      datos,
      categoria,
      actual,
      cambiaPresentaciones: antes.presentaciones !== ahora.presentaciones,
    });
    resultado('cambia', cambios);
  }

  return { filas, operaciones, categoriasNuevas: [...categoriasNuevas.values()] };
}
