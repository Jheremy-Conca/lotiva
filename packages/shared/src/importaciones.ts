import { z } from 'zod';

export const TIPOS_IMPORTACION = ['clientes', 'productos'] as const;
export type TipoImportacion = (typeof TIPOS_IMPORTACION)[number];

export const ETIQUETAS_TIPOS_IMPORTACION: Readonly<Record<TipoImportacion, string>> = {
  clientes: 'Clientes',
  productos: 'Productos',
};

/** Límites del archivo de Excel (aprobados por el usuario). */
export const IMPORTACION_TAMANO_MAXIMO = 5 * 1024 * 1024;
export const IMPORTACION_FILAS_MAXIMAS = 5000;

export interface ColumnaImportacion {
  campo: string;
  titulo: string;
  obligatoria: boolean;
  ayuda: string;
  ejemplo: string;
}

/**
 * Columnas de cada plantilla. El archivo se lee por el título de la columna, no
 * por su posición: se pueden mover o quitar las que no son obligatorias.
 */
export const COLUMNAS_IMPORTACION = {
  clientes: [
    {
      campo: 'tipoDocumento',
      titulo: 'Tipo de documento',
      obligatoria: true,
      ayuda: 'RUC o DNI.',
      ejemplo: 'RUC',
    },
    {
      campo: 'numeroDocumento',
      titulo: 'Número de documento',
      obligatoria: true,
      ayuda: '11 dígitos para RUC, 8 para DNI. Si ya existe, se actualiza ese cliente.',
      ejemplo: '20999999906',
    },
    {
      campo: 'nombre',
      titulo: 'Nombre o razón social',
      obligatoria: true,
      ayuda: 'Nombre del cliente.',
      ejemplo: 'Laboratorio Ejemplo S.A.C.',
    },
    {
      campo: 'direccion',
      titulo: 'Dirección',
      obligatoria: false,
      ayuda: '',
      ejemplo: 'Av. Ejemplo 123, Lima',
    },
    {
      campo: 'vendedor',
      titulo: 'Correo del vendedor',
      obligatoria: false,
      ayuda: 'Correo de un usuario activo de la empresa.',
      ejemplo: 'vendedor@ejemplo.test',
    },
    { campo: 'notas', titulo: 'Notas', obligatoria: false, ayuda: '', ejemplo: 'Paga a 30 días' },
    {
      campo: 'contacto',
      titulo: 'Contacto',
      obligatoria: false,
      ayuda: 'Nombre de una persona de contacto. Se agrega si el cliente aún no la tiene.',
      ejemplo: 'Ana Pérez',
    },
    {
      campo: 'telefono',
      titulo: 'Teléfono del contacto',
      obligatoria: false,
      ayuda: '',
      ejemplo: '+51 999 999 999',
    },
    {
      campo: 'correo',
      titulo: 'Correo del contacto',
      obligatoria: false,
      ayuda: '',
      ejemplo: 'ana@ejemplo.test',
    },
  ],
  productos: [
    {
      campo: 'codigo',
      titulo: 'Código',
      obligatoria: false,
      ayuda:
        'Vacío para un producto nuevo. Con el código del sistema (P-00001) se actualiza ese producto.',
      ejemplo: '',
    },
    {
      campo: 'nombre',
      titulo: 'Nombre',
      obligatoria: true,
      ayuda: 'Nombre del producto.',
      ejemplo: 'Ácido cítrico',
    },
    {
      campo: 'categoria',
      titulo: 'Categoría',
      obligatoria: false,
      ayuda: 'Si la categoría no existe, se crea.',
      ejemplo: 'Ácidos',
    },
    {
      campo: 'unidadBase',
      titulo: 'Unidad base',
      obligatoria: false,
      ayuda: 'g, kg, ml, L o unidad. Obligatoria en productos nuevos.',
      ejemplo: 'kg',
    },
    {
      campo: 'presentaciones',
      titulo: 'Presentaciones',
      obligatoria: false,
      ayuda: 'Nombre: cantidad unidad, separadas por punto y coma. Reemplazan a las que ya tiene.',
      ejemplo: 'Balde: 20 kg; Sobre: 70 g',
    },
  ],
} as const satisfies Record<TipoImportacion, readonly ColumnaImportacion[]>;

export type CampoImportacion<T extends TipoImportacion> =
  (typeof COLUMNAS_IMPORTACION)[T][number]['campo'];

export const ESTADOS_FILA_IMPORTACION = ['nuevo', 'cambia', 'sin_cambios', 'error'] as const;
export type EstadoFilaImportacion = (typeof ESTADOS_FILA_IMPORTACION)[number];

export const ETIQUETAS_ESTADOS_FILA: Readonly<Record<EstadoFilaImportacion, string>> = {
  nuevo: 'Nuevo',
  cambia: 'Cambia',
  sin_cambios: 'Sin cambios',
  error: 'Error',
};

export const filaImportacionSchema = z.object({
  /** Número de fila en el Excel (la fila 1 son los títulos). */
  fila: z.number().int(),
  estado: z.enum(ESTADOS_FILA_IMPORTACION),
  /** Documento del cliente o código del producto. */
  clave: z.string().nullable(),
  nombre: z.string().nullable(),
  errores: z.array(z.string()),
  avisos: z.array(z.string()),
  /** Qué cambia en un registro que ya existe. */
  cambios: z.array(z.string()),
});
export type FilaImportacion = z.infer<typeof filaImportacionSchema>;

export const resumenImportacionSchema = z.object({
  nuevos: z.number().int(),
  cambian: z.number().int(),
  sinCambios: z.number().int(),
  errores: z.number().int(),
});
export type ResumenImportacion = z.infer<typeof resumenImportacionSchema>;

export const huellaSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, 'Vuelve a revisar el archivo antes de importarlo');

/** Revisión del archivo: no guarda nada. */
export const vistaPreviaImportacionSchema = z.object({
  tipo: z.enum(TIPOS_IMPORTACION),
  /** SHA-256 del archivo: identifica el archivo exacto que se revisó. */
  huella: huellaSchema,
  archivo: z.string(),
  resumen: resumenImportacionSchema,
  filas: z.array(filaImportacionSchema),
  /** Avisos del archivo completo, como columnas que no se usan. */
  avisos: z.array(z.string()),
  /** Si este mismo archivo ya se importó, cuándo y quién. */
  yaImportado: z.object({ fecha: z.string(), usuario: z.string().nullable() }).nullable(),
});
export type VistaPreviaImportacion = z.infer<typeof vistaPreviaImportacionSchema>;

export const resultadoImportacionSchema = z.object({
  id: z.uuid(),
  resumen: resumenImportacionSchema,
});
export type ResultadoImportacion = z.infer<typeof resultadoImportacionSchema>;

/** Quita tildes, mayúsculas y signos, para comparar nombres parecidos. */
export function nombreComparable(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
