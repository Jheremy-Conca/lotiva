import { BadRequestException } from '@nestjs/common';
import {
  COLUMNAS_IMPORTACION,
  IMPORTACION_FILAS_MAXIMAS,
  nombreComparable,
  type CampoImportacion,
  type TipoImportacion,
} from '@lotiva/shared';
import { readSheet, type CellValue } from 'read-excel-file/node';

/** Una celda ya leída: el texto y si en el Excel era un número. */
export interface Celda {
  texto: string;
  numerica: boolean;
}

export interface FilaLeida<T extends TipoImportacion> {
  /** Número de fila en el Excel (la 1 son los títulos). */
  numero: number;
  celdas: Partial<Record<CampoImportacion<T>, Celda>>;
}

export interface HojaLeida<T extends TipoImportacion> {
  filas: FilaLeida<T>[];
  /** Avisos del archivo completo (por ejemplo, columnas que no se usan). */
  avisos: string[];
}

function aCelda(valor: CellValue | null): Celda | undefined {
  if (valor === null) return undefined;
  if (typeof valor === 'number') {
    // Los enteros grandes (un RUC escrito como número) no deben salir en notación científica.
    const texto = Number.isSafeInteger(valor) ? valor.toFixed(0) : String(valor);
    return { texto, numerica: true };
  }
  if (valor instanceof Date) return { texto: valor.toISOString().slice(0, 10), numerica: false };
  const texto = String(valor).trim();
  return texto === '' ? undefined : { texto, numerica: false };
}

/**
 * Lee la primera hoja del Excel. La fila 1 tiene los títulos de las columnas,
 * que se reconocen sin importar mayúsculas, tildes ni el orden. Las filas
 * vacías se ignoran.
 */
export async function leerHoja<T extends TipoImportacion>(
  tipo: T,
  datos: Buffer,
): Promise<HojaLeida<T>> {
  let hoja: CellValue[][];
  try {
    hoja = (await readSheet(datos)) as CellValue[][];
  } catch {
    throw new BadRequestException(
      'No se pudo leer el archivo. Usa un Excel (.xlsx), por ejemplo la plantilla',
    );
  }

  const [titulos, ...resto] = hoja;
  if (!titulos || titulos.every((celda) => aCelda(celda) === undefined)) {
    throw new BadRequestException('El archivo está vacío. Usa la plantilla');
  }

  const columnas: readonly { campo: string; titulo: string; obligatoria: boolean }[] =
    COLUMNAS_IMPORTACION[tipo];
  const porTitulo = new Map(columnas.map((c) => [nombreComparable(c.titulo), c]));
  const indices = new Map<string, number>();
  const avisos: string[] = [];
  const problemas: string[] = [];

  titulos.forEach((celda, indice) => {
    const titulo = aCelda(celda)?.texto;
    if (titulo === undefined) return;
    const columna = porTitulo.get(nombreComparable(titulo));
    if (!columna) {
      avisos.push(`No se usa la columna "${titulo}"`);
    } else if (indices.has(columna.campo)) {
      problemas.push(`La columna "${columna.titulo}" está repetida`);
    } else {
      indices.set(columna.campo, indice);
    }
  });
  for (const columna of columnas) {
    if (columna.obligatoria && !indices.has(columna.campo)) {
      problemas.push(`Falta la columna "${columna.titulo}"`);
    }
  }
  if (problemas.length > 0) {
    throw new BadRequestException([...problemas, 'Usa los títulos de la plantilla']);
  }

  const filas: FilaLeida<T>[] = [];
  resto.forEach((valores, i) => {
    const celdas: Partial<Record<string, Celda>> = {};
    for (const [campo, indice] of indices) {
      const celda = aCelda(valores[indice] ?? null);
      if (celda) celdas[campo] = celda;
    }
    if (Object.keys(celdas).length > 0) {
      filas.push({ numero: i + 2, celdas });
    }
  });

  if (filas.length === 0) throw new BadRequestException('El archivo no tiene filas para importar');
  if (filas.length > IMPORTACION_FILAS_MAXIMAS) {
    throw new BadRequestException(
      `El archivo tiene ${String(filas.length)} filas. El máximo es ${String(IMPORTACION_FILAS_MAXIMAS)}: divídelo en varios archivos`,
    );
  }
  return { filas, avisos };
}
