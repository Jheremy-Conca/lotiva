import {
  COLUMNAS_IMPORTACION,
  ETIQUETAS_TIPOS_IMPORTACION,
  IMPORTACION_FILAS_MAXIMAS,
  type TipoImportacion,
} from '@lotiva/shared';
import writeXlsxFile from 'write-excel-file/node';

const NOTAS: Readonly<Record<TipoImportacion, readonly string[]>> = {
  clientes: [
    'Una fila por cliente. Si el documento ya está registrado, se actualiza ese cliente.',
    'En un cliente que ya existe, las celdas vacías no cambian nada.',
    'Un contacto se agrega solo si el cliente no tiene ya uno con ese nombre.',
  ],
  productos: [
    'Una fila por producto. Deja vacío el código para un producto nuevo: el sistema le pone uno.',
    'Para actualizar un producto, escribe su código del sistema (por ejemplo, P-00001).',
    'En un producto que ya existe, las celdas vacías no cambian nada.',
  ],
};

/**
 * Plantilla de Excel: la primera hoja tiene solo los títulos (ahí se llenan los
 * datos) y la segunda explica cada columna con un ejemplo.
 */
export async function crearPlantilla(tipo: TipoImportacion): Promise<Buffer> {
  const columnas = COLUMNAS_IMPORTACION[tipo];
  const negrita = (value: string) => ({ value, fontWeight: 'bold' as const });

  return writeXlsxFile([
    {
      sheet: ETIQUETAS_TIPOS_IMPORTACION[tipo],
      data: [columnas.map((c) => negrita(c.titulo))],
      columns: columnas.map((c) => ({ width: Math.max(16, c.titulo.length + 4) })),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Instrucciones',
      data: [
        [negrita('Columna'), negrita('Obligatoria'), negrita('Qué escribir'), negrita('Ejemplo')],
        ...columnas.map((c) => [c.titulo, c.obligatoria ? 'Sí' : 'No', c.ayuda, c.ejemplo]),
        [],
        ...NOTAS[tipo].map((nota) => [nota]),
        [
          `Máximo ${String(IMPORTACION_FILAS_MAXIMAS)} filas y 5 MB. Antes de guardar, el sistema muestra una vista previa.`,
        ],
      ],
      columns: [{ width: 24 }, { width: 12 }, { width: 70 }, { width: 30 }],
    },
  ]).toBuffer();
}
