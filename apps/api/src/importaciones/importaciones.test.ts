import type { Cliente, Producto } from '@lotiva/shared';
import { describe, expect, it } from 'vitest';
import writeXlsxFile from 'write-excel-file/node';
import { analizarClientes, claveDocumento } from './analisis-clientes.js';
import { analizarProductos, leerPresentaciones } from './analisis-productos.js';
import { leerHoja, type Celda, type FilaLeida } from './lectura.js';
import { crearPlantilla } from './plantilla.js';

// Datos ficticios. 20999999906 y 10999999901 son RUC con dígito verificador válido.
const RUC = '20999999906';
const VENDEDOR = { id: '00000000-0000-4000-8000-000000000001', nombre: 'Vera Vendedora' };

function celda(texto: string, numerica = false): Celda {
  return { texto, numerica };
}

function filaCliente(numero: number, valores: Record<string, string>): FilaLeida<'clientes'> {
  return {
    numero,
    celdas: Object.fromEntries(Object.entries(valores).map(([campo, v]) => [campo, celda(v)])),
  };
}

function filaProducto(numero: number, valores: Record<string, string>): FilaLeida<'productos'> {
  return {
    numero,
    celdas: Object.fromEntries(Object.entries(valores).map(([campo, v]) => [campo, celda(v)])),
  };
}

const clienteExistente: Cliente = {
  id: '00000000-0000-4000-8000-0000000000c1',
  tipoDocumento: 'ruc',
  numeroDocumento: RUC,
  nombre: 'Laboratorio Ejemplo S.A.C.',
  direccion: 'Av. Antigua 1',
  notas: null,
  vendedor: null,
  activo: true,
  contactos: [
    {
      id: '00000000-0000-4000-8000-0000000000d1',
      nombre: 'Ana Pérez',
      telefono: null,
      correo: null,
    },
  ],
};

const productoExistente: Producto = {
  id: '00000000-0000-4000-8000-0000000000e1',
  codigo: 'P-00001',
  nombre: 'Ácido cítrico',
  categoria: { id: '00000000-0000-4000-8000-0000000000f1', nombre: 'Ácidos' },
  unidadBase: 'kg',
  activo: true,
  precioLista: null,
  presentaciones: [
    {
      id: '00000000-0000-4000-8000-0000000000a1',
      nombre: 'Balde',
      cantidad: '20',
      unidad: 'kg',
      cantidadBase: '20',
    },
  ],
};

describe('leerHoja', () => {
  async function excel(filas: (string | number | null)[][]): Promise<Buffer> {
    return writeXlsxFile(filas).toBuffer();
  }

  it('reconoce las columnas por su título, sin importar orden, mayúsculas ni tildes', async () => {
    const hoja = await leerHoja(
      'clientes',
      await excel([
        ['NOMBRE O RAZON SOCIAL', 'numero de documento', 'Tipo de documento', 'Otra cosa'],
        ['Cliente Uno', 20999999906, 'RUC', 'x'],
        [null, null, null, null],
        ['Cliente Dos', 1234567, 'DNI', null],
      ]),
    );
    expect(hoja.avisos).toEqual(['No se usa la columna "Otra cosa"']);
    expect(hoja.filas).toEqual([
      {
        numero: 2,
        celdas: {
          nombre: celda('Cliente Uno'),
          numeroDocumento: celda('20999999906', true),
          tipoDocumento: celda('RUC'),
        },
      },
      // La fila 3 está vacía y se ignora; la numeración sigue la del Excel.
      {
        numero: 4,
        celdas: {
          nombre: celda('Cliente Dos'),
          numeroDocumento: celda('1234567', true),
          tipoDocumento: celda('DNI'),
        },
      },
    ]);
  });

  it('rechaza un archivo sin las columnas obligatorias', async () => {
    await expect(
      leerHoja('clientes', await excel([['Nombre o razón social'], ['X']])),
    ).rejects.toThrow('Bad Request');
    try {
      await leerHoja('clientes', await excel([['Nombre o razón social'], ['X']]));
    } catch (error) {
      expect((error as { getResponse(): { message: string[] } }).getResponse().message).toEqual([
        'Falta la columna "Tipo de documento"',
        'Falta la columna "Número de documento"',
        'Usa los títulos de la plantilla',
      ]);
    }
  });

  it('rechaza lo que no es un Excel y un archivo sin filas', async () => {
    await expect(leerHoja('productos', Buffer.from('hola'))).rejects.toThrow(
      'No se pudo leer el archivo',
    );
    await expect(leerHoja('productos', await excel([['Nombre']]))).rejects.toThrow(
      'El archivo no tiene filas para importar',
    );
  });

  it('acepta 5000 filas y rechaza 5001', async () => {
    const filas = (n: number) => [
      ['Nombre'],
      ...Array.from({ length: n }, (_, i) => [`P ${String(i)}`]),
    ];
    expect((await leerHoja('productos', await excel(filas(5000)))).filas).toHaveLength(5000);
    await expect(leerHoja('productos', await excel(filas(5001)))).rejects.toThrow(
      'El archivo tiene 5001 filas. El máximo es 5000',
    );
  });

  it('lee la plantilla vacía: tiene todas las columnas y ninguna fila', async () => {
    for (const tipo of ['clientes', 'productos'] as const) {
      await expect(leerHoja(tipo, await crearPlantilla(tipo))).rejects.toThrow(
        'El archivo no tiene filas para importar',
      );
    }
  });
});

describe('analizarClientes', () => {
  const existentes = new Map([[claveDocumento('ruc', RUC), clienteExistente]]);
  const vendedores = new Map([['vera@ejemplo.test', VENDEDOR]]);

  it('marca nuevo, cambia y sin cambios', () => {
    const { filas, operaciones } = analizarClientes(
      [
        filaCliente(2, {
          tipoDocumento: 'dni',
          numeroDocumento: '12345678',
          nombre: 'Persona Uno',
        }),
        filaCliente(3, {
          tipoDocumento: 'RUC',
          numeroDocumento: RUC,
          nombre: 'Laboratorio Ejemplo S.A.C.',
          direccion: 'Av. Nueva 2',
          vendedor: 'VERA@ejemplo.test',
          contacto: 'Beto Ruiz',
        }),
      ],
      existentes,
      vendedores,
    );
    expect(filas.map((f) => [f.fila, f.estado, f.clave])).toEqual([
      [2, 'nuevo', 'DNI 12345678'],
      [3, 'cambia', `RUC ${RUC}`],
    ]);
    expect(filas[1]?.cambios).toEqual([
      'Dirección: Av. Antigua 1 → Av. Nueva 2',
      'Vendedor: (vacío) → Vera Vendedora',
      'Contacto nuevo: Beto Ruiz',
    ]);
    const editar = operaciones[1];
    expect(editar?.tipo === 'editar' && editar.contactosNuevos.map((c) => c.nombre)).toEqual([
      'Beto Ruiz',
    ]);
    expect(editar?.datos.vendedorId).toBe(VENDEDOR.id);
  });

  it('en un cliente que existe, las celdas vacías no cambian nada y el contacto repetido no se agrega', () => {
    const { filas, operaciones } = analizarClientes(
      [
        filaCliente(2, {
          tipoDocumento: 'ruc',
          numeroDocumento: RUC,
          nombre: 'Laboratorio Ejemplo S.A.C.',
          contacto: 'ana perez',
          telefono: '999 111 222',
        }),
      ],
      existentes,
      vendedores,
    );
    expect(filas[0]).toMatchObject({
      estado: 'sin_cambios',
      avisos: ['El contacto Ana Pérez ya existe: sus datos no se cambian'],
    });
    expect(operaciones).toEqual([]);
  });

  it('recupera los ceros de un DNI que Excel guardó como número', () => {
    const { filas } = analizarClientes(
      [
        {
          numero: 2,
          celdas: {
            tipoDocumento: celda('DNI'),
            numeroDocumento: celda('1234567', true),
            nombre: celda('Persona'),
          },
        },
      ],
      new Map(),
      vendedores,
    );
    expect(filas[0]).toMatchObject({ estado: 'nuevo', clave: 'DNI 01234567' });
  });

  it('explica cada error de la fila', () => {
    const { filas, operaciones } = analizarClientes(
      [
        filaCliente(2, { tipoDocumento: 'CE', numeroDocumento: '123', nombre: 'X' }),
        filaCliente(3, { tipoDocumento: 'RUC', numeroDocumento: '20999999907', nombre: '' }),
        filaCliente(4, {
          tipoDocumento: 'DNI',
          numeroDocumento: '12345678',
          nombre: 'Persona',
          vendedor: 'nadie@ejemplo.test',
          telefono: '999',
        }),
        filaCliente(5, {
          tipoDocumento: 'DNI',
          numeroDocumento: '87654321',
          nombre: 'A',
          contacto: 'C',
          correo: 'malo',
        }),
      ],
      new Map(),
      vendedores,
    );
    expect(filas.map((f) => f.estado)).toEqual(['error', 'error', 'error', 'error']);
    expect(filas[0]?.errores).toEqual(['Tipo de documento no válido: escribe RUC o DNI']);
    expect(filas[1]?.errores).toEqual([
      'Escribe el nombre o la razón social',
      'RUC no válido: revisa los dígitos',
    ]);
    expect(filas[2]?.errores).toEqual([
      'No hay un usuario activo con el correo nadie@ejemplo.test en esta empresa',
      'Escribe el nombre del contacto',
    ]);
    expect(filas[3]?.errores).toEqual(['Contacto: Correo no válido']);
    expect(operaciones).toEqual([]);
  });

  it('un documento repetido en el archivo es un error en todas sus filas', () => {
    const { filas } = analizarClientes(
      [
        filaCliente(2, { tipoDocumento: 'DNI', numeroDocumento: '12345678', nombre: 'A' }),
        filaCliente(3, { tipoDocumento: 'DNI', numeroDocumento: '11111111', nombre: 'B' }),
        filaCliente(4, { tipoDocumento: 'dni', numeroDocumento: '12345678', nombre: 'C' }),
      ],
      new Map(),
      vendedores,
    );
    expect(filas.map((f) => [f.estado, f.errores])).toEqual([
      ['error', ['El documento se repite en la fila 4']],
      ['nuevo', []],
      ['error', ['El documento se repite en la fila 2']],
    ]);
  });
});

describe('leerPresentaciones', () => {
  it('lee "Nombre: cantidad unidad" separadas por punto y coma, con coma o punto decimal', () => {
    expect(
      leerPresentaciones('Balde: 20 kg; Sobre: 70g ;Frasco chico: 0,5 L; Caja: 12 unidades'),
    ).toEqual({
      presentaciones: [
        { nombre: 'Balde', cantidad: '20', unidad: 'kg' },
        { nombre: 'Sobre', cantidad: '70', unidad: 'g' },
        { nombre: 'Frasco chico', cantidad: '0,5', unidad: 'L' },
        { nombre: 'Caja', cantidad: '12', unidad: 'unidad' },
      ],
    });
  });

  it('explica lo que no entiende', () => {
    expect(leerPresentaciones('Balde 20 kg; Sobre: 70 oz')).toEqual({
      errores: [
        'No se entiende la presentación "Balde 20 kg". Escríbela así: Balde: 20 kg',
        'Unidad no válida en "Sobre: 70 oz": usa g, kg, ml, L o unidad',
      ],
    });
  });
});

describe('analizarProductos', () => {
  const existentes = new Map([['P-00001', productoExistente]]);
  const categorias = new Map([
    ['ácidos', { id: '00000000-0000-4000-8000-0000000000f1', nombre: 'Ácidos', activa: true }],
    ['viejos', { id: '00000000-0000-4000-8000-0000000000f2', nombre: 'Viejos', activa: false }],
  ]);
  const nombres = [{ codigo: 'P-00001', nombre: 'Ácido cítrico' }];

  it('sin código es nuevo; con código actualiza; avisa nombres parecidos', () => {
    const { filas, operaciones, categoriasNuevas } = analizarProductos(
      [
        filaProducto(2, { nombre: 'ACIDO CITRICO', unidadBase: 'kg', categoria: 'Ácidos' }),
        filaProducto(3, {
          codigo: 'p-00001',
          nombre: 'Ácido cítrico',
          presentaciones: 'Balde: 20 kg; Sobre: 70 g',
        }),
        filaProducto(4, { nombre: 'Glicerina', unidadBase: 'L', categoria: 'Alcoholes' }),
        filaProducto(5, { nombre: 'glicerina', unidadBase: 'L', categoria: 'alcoholes' }),
      ],
      existentes,
      categorias,
      nombres,
    );
    expect(filas.map((f) => [f.fila, f.estado])).toEqual([
      [2, 'nuevo'],
      [3, 'cambia'],
      [4, 'nuevo'],
      [5, 'nuevo'],
    ]);
    expect(filas[0]?.avisos).toEqual(['Se parece a P-00001 Ácido cítrico, que ya existe']);
    expect(filas[1]?.cambios).toEqual(['Presentaciones: Balde: 20 kg → Balde: 20 kg; Sobre: 70 g']);
    expect(filas[2]?.avisos).toEqual(['Se creará la categoría Alcoholes']);
    expect(filas[3]?.avisos).toEqual([
      'Se creará la categoría alcoholes',
      'Se parece al producto de la fila 4',
    ]);
    // La categoría nueva se crea una sola vez.
    expect(categoriasNuevas).toEqual(['Alcoholes']);
    const editar = operaciones[1];
    expect(editar?.tipo === 'editar' && editar.cambiaPresentaciones).toBe(true);
    // La categoría que ya tenía se mantiene porque la celda está vacía.
    expect(editar?.datos.categoriaId).toBe('00000000-0000-4000-8000-0000000000f1');
  });

  it('en un producto que existe, las celdas vacías no cambian nada', () => {
    const { filas, operaciones } = analizarProductos(
      [
        filaProducto(2, {
          codigo: 'P-00001',
          nombre: 'Ácido cítrico',
          presentaciones: 'Balde: 20,000 kg',
        }),
      ],
      existentes,
      categorias,
      nombres,
    );
    expect(filas[0]?.estado).toBe('sin_cambios');
    expect(operaciones).toEqual([]);
  });

  it('avisa que se quita el precio de lista si cambia la unidad base', () => {
    const conPrecio = new Map([
      ['P-00001', { ...productoExistente, precioLista: { precio: '42', moneda: 'PEN' as const } }],
    ]);
    const fila = (unidadBase: string) =>
      analizarProductos(
        [filaProducto(2, { codigo: 'P-00001', nombre: 'Ácido cítrico', unidadBase })],
        conPrecio,
        categorias,
        nombres,
      ).filas[0];
    expect(fila('g')?.estado).toBe('cambia');
    expect(fila('g')?.avisos).toEqual(['Cambia la unidad base: se quitará el precio de lista']);
    expect(fila('kg')?.avisos).toEqual([]);
  });

  it('aplica las reglas de unidades aprobadas', () => {
    const { filas } = analizarProductos(
      [
        filaProducto(2, {
          nombre: 'Uno',
          unidadBase: 'kg',
          presentaciones: 'Sobre: 70 g; Gotero: 5 ml',
        }),
        filaProducto(3, {
          nombre: 'Dos',
          unidadBase: 'unidad',
          presentaciones: 'Media: 2,5 unidad',
        }),
        filaProducto(4, { codigo: 'P-00001', nombre: 'Ácido cítrico', unidadBase: 'L' }),
      ],
      existentes,
      categorias,
      nombres,
    );
    expect(filas[0]?.errores).toEqual([
      'Presentación Gotero: No se puede usar ml en un producto en kg',
    ]);
    expect(filas[1]?.errores).toEqual(['Presentación Media: Las unidades van enteras']);
    // Cambiar la unidad base a L choca con el balde en kg que ya tiene.
    expect(filas[2]?.errores).toEqual([
      'Presentación Balde: No se puede usar kg en un producto en L',
    ]);
  });

  it('explica cada error de la fila', () => {
    const { filas, operaciones } = analizarProductos(
      [
        filaProducto(2, { codigo: 'P-00099', nombre: 'X' }),
        filaProducto(3, { nombre: 'Y' }),
        filaProducto(4, { nombre: 'Z', unidadBase: 'libras', categoria: 'Viejos' }),
        filaProducto(5, { codigo: 'P-00001', nombre: '' }),
        filaProducto(6, { codigo: 'P-00001', nombre: 'Otro' }),
      ],
      existentes,
      categorias,
      nombres,
    );
    expect(filas.map((f) => f.errores)).toEqual([
      ['No existe el producto P-00099 en esta empresa'],
      ['Falta la unidad base'],
      ['La categoría Viejos está desactivada', 'Unidad base no válida: usa g, kg, ml, L o unidad'],
      ['El código se repite en la fila 6', 'Escribe el nombre del producto'],
      ['El código se repite en la fila 5'],
    ]);
    expect(operaciones).toEqual([]);
  });
});
