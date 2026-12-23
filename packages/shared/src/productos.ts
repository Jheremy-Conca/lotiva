import { z } from 'zod';
import { ESTADOS_FILTRO } from './clientes.js';
import { MONEDAS, precioSchema } from './montos.js';
import { UNIDADES, cantidadSchema, compatibles, validarCantidadEnUnidad } from './unidades.js';

export const PRODUCTOS_POR_PAGINA = 20;
export const MAXIMO_PRESENTACIONES = 20;

/** Código automático por empresa: P-00001, P-00002… */
export function codigoProducto(numero: number): string {
  return `P-${String(numero).padStart(5, '0')}`;
}

const unidadSchema = z.enum(UNIDADES, { error: 'Elige una unidad' });

const nombreSchema = (mensaje: string) =>
  z.string().trim().min(1, mensaje).max(200, 'Nombre demasiado largo');

// Categorías ---------------------------------------------------------------------

export const datosCategoriaSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Escribe el nombre de la categoría')
    .max(80, 'Nombre demasiado largo'),
});

export const categoriaSchema = z.object({
  id: z.uuid(),
  nombre: z.string(),
  activa: z.boolean(),
  /** Productos activos con esta categoría. */
  productos: z.number().int(),
});
export type Categoria = z.infer<typeof categoriaSchema>;

export const respuestaCategoriasSchema = z.array(categoriaSchema);

export const cambioActivaCategoriaSchema = z.object({
  activa: z.boolean({ error: 'Indica si queda activa o no' }),
});

// Productos -----------------------------------------------------------------------

export const presentacionSchema = z.object({
  nombre: nombreSchema('Escribe el nombre de la presentación').max(80, 'Nombre demasiado largo'),
  cantidad: cantidadSchema,
  unidad: unidadSchema,
});

/** Datos de un producto al crearlo o editarlo. El código lo pone el sistema. */
export const datosProductoSchema = z
  .object({
    nombre: nombreSchema('Escribe el nombre del producto'),
    categoriaId: z
      .union([z.uuid('Categoría no válida'), z.literal('')])
      .transform((valor) => (valor === '' ? null : valor))
      .nullable()
      .default(null),
    unidadBase: unidadSchema,
    presentaciones: z
      .array(presentacionSchema)
      .max(MAXIMO_PRESENTACIONES, `Máximo ${String(MAXIMO_PRESENTACIONES)} presentaciones`)
      .default([]),
  })
  .superRefine((datos, ctx) => {
    const vistos = new Set<string>();
    datos.presentaciones.forEach((presentacion, i) => {
      if (!compatibles(presentacion.unidad, datos.unidadBase)) {
        ctx.addIssue({
          code: 'custom',
          path: ['presentaciones', i, 'unidad'],
          message: `No se puede usar ${presentacion.unidad} en un producto en ${datos.unidadBase}`,
        });
      }
      const error = validarCantidadEnUnidad(presentacion.cantidad, presentacion.unidad);
      if (error)
        ctx.addIssue({ code: 'custom', path: ['presentaciones', i, 'cantidad'], message: error });
      const clave = presentacion.nombre.toLocaleLowerCase('es');
      if (vistos.has(clave)) {
        ctx.addIssue({
          code: 'custom',
          path: ['presentaciones', i, 'nombre'],
          message: 'Ya hay otra presentación con ese nombre',
        });
      }
      vistos.add(clave);
    });
  });
export type DatosProducto = z.infer<typeof datosProductoSchema>;

const vacioComoNoEnviado = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

/** Filtros del listado de productos (vienen en la URL). */
export const filtroProductosSchema = z.object({
  busqueda: vacioComoNoEnviado(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  categoriaId: vacioComoNoEnviado(z.uuid('Categoría no válida')),
  estado: z.preprocess(
    (valor) => (valor === '' ? undefined : valor),
    z.enum(ESTADOS_FILTRO, { error: 'Estado no válido' }).default('activos'),
  ),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroProductos = z.infer<typeof filtroProductosSchema>;

const categoriaResumenSchema = z.object({ id: z.uuid(), nombre: z.string() });

// Precio de lista -------------------------------------------------------------------

/**
 * Precio de lista: valor unitario sin IGV por la unidad base del producto, en soles o
 * dólares. Se propone en una proforma cuando al cliente nunca se le cotizó ese producto.
 */
export const precioListaSchema = z.object({
  precio: z.string(),
  moneda: z.enum(MONEDAS),
});
export type PrecioLista = z.infer<typeof precioListaSchema>;

/** Cambio del precio de lista. Con el precio vacío, el producto queda sin precio de lista. */
export const cambioPrecioListaSchema = z
  .object({
    precio: z.preprocess(
      (valor) => (typeof valor === 'string' && valor.trim() === '' ? null : valor),
      precioSchema.nullable(),
    ),
    moneda: z.enum(MONEDAS, { error: 'Elige la moneda' }),
  })
  .transform(({ precio, moneda }): PrecioLista | null =>
    precio === null ? null : { precio, moneda },
  );
export type CambioPrecioLista = z.output<typeof cambioPrecioListaSchema>;

export const productoResumenSchema = z.object({
  id: z.uuid(),
  codigo: z.string(),
  nombre: z.string(),
  categoria: categoriaResumenSchema.nullable(),
  unidadBase: z.enum(UNIDADES),
  presentaciones: z.number().int(),
  activo: z.boolean(),
  precioLista: precioListaSchema.nullable(),
});
export type ProductoResumen = z.infer<typeof productoResumenSchema>;

export const productoSchema = productoResumenSchema.extend({
  presentaciones: z.array(
    z.object({
      id: z.uuid(),
      nombre: z.string(),
      cantidad: z.string(),
      unidad: z.enum(UNIDADES),
      /** La misma cantidad en la unidad base del producto. */
      cantidadBase: z.string(),
    }),
  ),
});
export type Producto = z.infer<typeof productoSchema>;

export const respuestaProductosSchema = z.object({
  elementos: z.array(productoResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaProductos = z.infer<typeof respuestaProductosSchema>;

export const cambioActivoProductoSchema = z.object({
  activo: z.boolean({ error: 'Indica si queda activo o no' }),
});
