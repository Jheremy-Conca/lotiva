import { z } from 'zod';
import { ESTADOS_FILTRO, rucValido } from './clientes.js';

export const PROVEEDORES_POR_PAGINA = 20;

/** RUC para proveedores del Perú; "extranjero" para los de afuera, con su identificación. */
export const TIPOS_DOCUMENTO_PROVEEDOR = ['ruc', 'extranjero'] as const;
export type TipoDocumentoProveedor = (typeof TIPOS_DOCUMENTO_PROVEEDOR)[number];

export const ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR: Readonly<Record<TipoDocumentoProveedor, string>> =
  {
    ruc: 'RUC',
    extranjero: 'Extranjero',
  };

/** Texto opcional de un formulario: "" o solo espacios se guarda como vacío (null). */
const textoOpcional = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensaje)
    .transform((valor) => (valor === '' ? null : valor))
    .nullable()
    .default(null);

/** Datos de un proveedor al crearlo o editarlo. El documento no se repite en la empresa. */
export const datosProveedorSchema = z
  .object({
    tipoDocumento: z.enum(TIPOS_DOCUMENTO_PROVEEDOR, { error: 'Elige RUC o Extranjero' }),
    numeroDocumento: z.string().trim(),
    nombre: z.string().trim().min(1, 'Escribe la razón social').max(200, 'Nombre demasiado largo'),
    direccion: textoOpcional(300, 'Dirección demasiado larga'),
    contacto: textoOpcional(120, 'Nombre de contacto demasiado largo'),
    telefono: textoOpcional(30, 'Teléfono demasiado largo').refine(
      (valor) => valor === null || /^\+?[\d\s()-]{6,}$/.test(valor),
      'Teléfono no válido: usa solo números, espacios, +, - o paréntesis',
    ),
    correo: textoOpcional(254, 'Correo demasiado largo').refine(
      (valor) => valor === null || z.email().safeParse(valor).success,
      'Correo no válido',
    ),
    notas: textoOpcional(2000, 'Las notas no pueden pasar de 2000 caracteres'),
  })
  .superRefine((datos, ctx) => {
    const { tipoDocumento: tipo, numeroDocumento: numero } = datos;
    if (tipo === 'ruc' && !rucValido(numero)) {
      ctx.addIssue({
        code: 'custom',
        path: ['numeroDocumento'],
        message: /^\d{11}$/.test(numero)
          ? 'RUC no válido: revisa los dígitos'
          : 'El RUC tiene 11 dígitos',
      });
    }
    if (tipo === 'extranjero' && !/^[A-Z0-9][A-Z0-9 ./-]{2,19}$/.test(numero.toUpperCase())) {
      ctx.addIssue({
        code: 'custom',
        path: ['numeroDocumento'],
        message: 'Identificación de 3 a 20 letras o números',
      });
    }
  })
  .transform((datos) =>
    datos.tipoDocumento === 'extranjero'
      ? { ...datos, numeroDocumento: datos.numeroDocumento.toUpperCase() }
      : datos,
  );
export type DatosProveedor = z.infer<typeof datosProveedorSchema>;

const vacioComoNoEnviado = <T extends z.ZodType>(esquema: T) =>
  z.preprocess((valor) => (valor === '' ? undefined : valor), esquema.optional());

/** Filtros del listado de proveedores (vienen en la URL). */
export const filtroProveedoresSchema = z.object({
  busqueda: vacioComoNoEnviado(z.string().trim().max(100, 'Búsqueda demasiado larga')),
  estado: z.preprocess(
    (valor) => (valor === '' ? undefined : valor),
    z.enum(ESTADOS_FILTRO, { error: 'Estado no válido' }).default('activos'),
  ),
  pagina: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FiltroProveedores = z.infer<typeof filtroProveedoresSchema>;

export const proveedorResumenSchema = z.object({
  id: z.uuid(),
  tipoDocumento: z.enum(TIPOS_DOCUMENTO_PROVEEDOR),
  numeroDocumento: z.string(),
  nombre: z.string(),
  activo: z.boolean(),
});
export type ProveedorResumen = z.infer<typeof proveedorResumenSchema>;

export const proveedorSchema = proveedorResumenSchema.extend({
  direccion: z.string().nullable(),
  contacto: z.string().nullable(),
  telefono: z.string().nullable(),
  correo: z.string().nullable(),
  notas: z.string().nullable(),
});
export type Proveedor = z.infer<typeof proveedorSchema>;

export const respuestaProveedoresSchema = z.object({
  elementos: z.array(proveedorResumenSchema),
  total: z.number().int(),
  pagina: z.number().int(),
  porPagina: z.number().int(),
});
export type RespuestaProveedores = z.infer<typeof respuestaProveedoresSchema>;

export const cambioActivoProveedorSchema = z.object({
  activo: z.boolean({ error: 'Indica si queda activo o no' }),
});

/** Respuesta 409 cuando el documento ya está registrado: lleva el proveedor existente. */
export const proveedorDuplicadoSchema = z.object({
  message: z.string(),
  proveedorId: z.uuid(),
});
