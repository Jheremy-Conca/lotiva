// Importación desde Excel por HTTP, con PostgreSQL real (paso 2, tarea 2c).
import {
  resultadoImportacionSchema,
  vistaPreviaImportacionSchema,
  type VistaPreviaImportacion,
} from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import writeXlsxFile from 'write-excel-file/node';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

// Empresa I: Inés (Administradora), Iván (Encargado), Irma (Vendedora), Isaac (Solo lectura).
// Empresa J: Julia (Administradora).
const IDS = {
  empresaI: '00000000-0000-4000-8000-0000000007e1',
  empresaJ: '00000000-0000-4000-8000-0000000007e2',
  ines: '00000000-0000-4000-8000-0000000007a1',
  ivan: '00000000-0000-4000-8000-0000000007b1',
  irma: '00000000-0000-4000-8000-0000000007c1',
  isaac: '00000000-0000-4000-8000-0000000007d1',
  julia: '00000000-0000-4000-8000-0000000007f1',
} as const;

// RUC ficticios con dígito verificador válido.
const RUC = ['20999998004', '20999998012', '20999998021', '20999998039', '20999998047'] as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

const TITULOS_CLIENTES = [
  'Tipo de documento',
  'Número de documento',
  'Nombre o razón social',
  'Dirección',
  'Correo del vendedor',
  'Contacto',
  'Teléfono del contacto',
];
const TITULOS_PRODUCTOS = ['Código', 'Nombre', 'Categoría', 'Unidad base', 'Presentaciones'];

let admin: PrismaClient;
let prueba: AppPrueba;
let rolVendedorI: string;

const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

async function excel(filas: (string | number | null)[][]): Promise<Buffer> {
  return writeXlsxFile(filas).toBuffer();
}

function formulario(datos: Buffer, huella?: string): FormData {
  const form = new FormData();
  form.append('archivo', new Blob([new Uint8Array(datos)]), 'datos de prueba.xlsx');
  if (huella !== undefined) form.append('huella', huella);
  return form;
}

function vistaPrevia(quien: string, tipo: string, datos: Buffer) {
  return pedir(`/importaciones/${tipo}/vista-previa`, {
    usuario: quien,
    metodo: 'POST',
    formulario: formulario(datos),
  });
}

async function vistaPreviaOk(quien: string, tipo: string, datos: Buffer) {
  const respuesta = await vistaPrevia(quien, tipo, datos);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return vistaPreviaImportacionSchema.parse(respuesta.cuerpo);
}

function confirmar(quien: string, tipo: string, datos: Buffer, huella: string) {
  return pedir(`/importaciones/${tipo}/confirmar`, {
    usuario: quien,
    metodo: 'POST',
    formulario: formulario(datos, huella),
  });
}

async function importarOk(quien: string, tipo: string, datos: Buffer) {
  const previa = await vistaPreviaOk(quien, tipo, datos);
  const respuesta = await confirmar(quien, tipo, datos, previa.huella);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return { previa, resultado: resultadoImportacionSchema.parse(respuesta.cuerpo) };
}

function estados(previa: VistaPreviaImportacion) {
  return previa.filas.map((f) => [f.fila, f.estado, f.clave]);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesI = await crearEmpresaConRoles(admin, {
    id: IDS.empresaI,
    ruc: '20999999971',
    razonSocial: 'Empresa Prueba I S.A.C.',
  });
  const rolesJ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaJ,
    ruc: '20999999972',
    razonSocial: 'Empresa Prueba J S.A.C.',
  });
  rolVendedorI = rolesI.vendedor;
  await admin.usuario.createMany({
    data: [
      { id: IDS.ines, correo: 'ines.importar@ejemplo.test', nombre: 'Inés Prueba' },
      { id: IDS.ivan, correo: 'ivan.importar@ejemplo.test', nombre: 'Iván Prueba' },
      { id: IDS.irma, correo: 'irma.importar@ejemplo.test', nombre: 'Irma Prueba' },
      { id: IDS.isaac, correo: 'isaac.importar@ejemplo.test', nombre: 'Isaac Prueba' },
      { id: IDS.julia, correo: 'julia.importar@ejemplo.test', nombre: 'Julia Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaI, usuarioId: IDS.ines, rolId: rolesI.administrador },
      { empresaId: IDS.empresaI, usuarioId: IDS.ivan, rolId: rolesI.encargado },
      { empresaId: IDS.empresaI, usuarioId: IDS.irma, rolId: rolesI.vendedor },
      { empresaId: IDS.empresaI, usuarioId: IDS.isaac, rolId: rolesI.solo_lectura },
      { empresaId: IDS.empresaJ, usuarioId: IDS.julia, rolId: rolesJ.administrador },
    ],
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('permisos (tabla aprobada)', () => {
  it('Vendedor y Solo lectura no importan ni descargan la plantilla', async () => {
    const datos = await excel([TITULOS_CLIENTES, ['RUC', RUC[0], 'X', null, null, null, null]]);
    for (const quien of [IDS.irma, IDS.isaac]) {
      expect(await pedir('/importaciones/clientes/plantilla', { usuario: quien })).toMatchObject(
        SIN_PERMISO,
      );
      expect(await vistaPrevia(quien, 'clientes', datos)).toMatchObject(SIN_PERMISO);
      expect(await confirmar(quien, 'clientes', datos, 'a'.repeat(64))).toMatchObject(SIN_PERMISO);
    }
    expect((await pedir('/importaciones/clientes/plantilla')).estado).toBe(401);
  });

  it('además de importar, hay que poder crear y editar lo que se importa', async () => {
    // Se da el permiso de importar al Vendedor, que edita clientes pero no productos.
    await admin.rolPermiso.create({
      data: { empresaId: IDS.empresaI, rolId: rolVendedorI, permiso: 'importaciones.usar' },
    });
    try {
      const clientes = await excel([
        TITULOS_CLIENTES,
        ['RUC', RUC[0], 'X', null, null, null, null],
      ]);
      expect((await vistaPrevia(IDS.irma, 'clientes', clientes)).estado).toBe(200);
      const productos = await excel([TITULOS_PRODUCTOS, [null, 'X', null, 'kg', null]]);
      expect(await vistaPrevia(IDS.irma, 'productos', productos)).toMatchObject({
        estado: 403,
        cuerpo: { message: 'No tienes permiso para crear y editar productos' },
      });
    } finally {
      await admin.rolPermiso.delete({
        where: { rolId_permiso: { rolId: rolVendedorI, permiso: 'importaciones.usar' } },
      });
    }
  });

  it('Encargado descarga la plantilla de Excel', async () => {
    const respuesta = await pedir('/importaciones/productos/plantilla', { usuario: IDS.ivan });
    expect(respuesta.estado).toBe(200);
    expect(respuesta.tipo).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    // Un .xlsx es un ZIP: empieza con "PK".
    expect(
      Buffer.from(respuesta.cuerpo as Uint8Array)
        .subarray(0, 2)
        .toString(),
    ).toBe('PK');
    expect((await pedir('/importaciones/otros/plantilla', { usuario: IDS.ivan })).estado).toBe(400);
  });
});

describe('clientes', () => {
  it('la vista previa no guarda nada; confirmar guarda todo, con auditoría', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      [
        'RUC',
        RUC[0],
        'Cliente Uno S.A.C.',
        'Av. Uno 1',
        'irma.importar@ejemplo.test',
        'Ana',
        '999 000 111',
      ],
      ['DNI', 1234567, 'Persona Dos', null, null, null, null],
    ]);
    const antes = await admin.cliente.count({ where: { empresaId: IDS.empresaI } });
    const previa = await vistaPreviaOk(IDS.ivan, 'clientes', datos);
    expect(estados(previa)).toEqual([
      [2, 'nuevo', `RUC ${RUC[0]}`],
      [3, 'nuevo', 'DNI 01234567'],
    ]);
    expect(previa.resumen).toEqual({ nuevos: 2, cambian: 0, sinCambios: 0, errores: 0 });
    expect(previa.archivo).toBe('datos de prueba.xlsx');
    expect(previa.yaImportado).toBeNull();
    expect(await admin.cliente.count({ where: { empresaId: IDS.empresaI } })).toBe(antes);

    const respuesta = await confirmar(IDS.ivan, 'clientes', datos, previa.huella);
    expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);

    const uno = await admin.cliente.findUniqueOrThrow({
      where: {
        empresaId_tipoDocumento_numeroDocumento: {
          empresaId: IDS.empresaI,
          tipoDocumento: 'ruc',
          numeroDocumento: RUC[0],
        },
      },
      include: { contactos: true },
    });
    expect(uno).toMatchObject({
      nombre: 'Cliente Uno S.A.C.',
      direccion: 'Av. Uno 1',
      vendedorId: IDS.irma,
    });
    expect(uno.contactos).toMatchObject([{ nombre: 'Ana', telefono: '999 000 111', orden: 0 }]);
    expect(
      await admin.auditoria.findFirst({
        where: { empresaId: IDS.empresaI, entidadId: uno.id },
        select: { usuarioId: true, accion: true, valorNuevo: true },
      }),
    ).toEqual({
      usuarioId: IDS.ivan,
      accion: 'crear_cliente',
      valorNuevo: {
        documento: `RUC ${RUC[0]}`,
        nombre: 'Cliente Uno S.A.C.',
        direccion: 'Av. Uno 1',
        vendedor: 'Irma Prueba',
        notas: null,
        contactos: 'Ana · 999 000 111',
      },
    });
    expect(
      await admin.importacion.findFirst({
        where: { empresaId: IDS.empresaI, huella: previa.huella },
        select: { tipo: true, archivo: true, usuarioId: true, nuevos: true, actualizados: true },
      }),
    ).toEqual({
      tipo: 'clientes',
      archivo: 'datos de prueba.xlsx',
      usuarioId: IDS.ivan,
      nuevos: 2,
      actualizados: 0,
    });
  });

  it('el mismo archivo no se importa dos veces', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[1], 'Cliente Tres', null, null, null, null],
    ]);
    const { previa } = await importarOk(IDS.ivan, 'clientes', datos);
    const total = await admin.cliente.count({ where: { empresaId: IDS.empresaI } });

    expect(await confirmar(IDS.ivan, 'clientes', datos, previa.huella)).toMatchObject({
      estado: 409,
      cuerpo: { message: 'Este archivo ya se importó' },
    });
    const otraVez = await vistaPreviaOk(IDS.ines, 'clientes', datos);
    expect(otraVez.yaImportado).toMatchObject({ usuario: 'Iván Prueba' });
    expect(await admin.cliente.count({ where: { empresaId: IDS.empresaI } })).toBe(total);
  });

  it('dos confirmaciones simultáneas del mismo archivo guardan una sola vez', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[2], 'Cliente Cuatro', null, null, null, null],
    ]);
    const previa = await vistaPreviaOk(IDS.ivan, 'clientes', datos);
    const respuestas = await Promise.all(
      [IDS.ivan, IDS.ines, IDS.ivan].map((quien) =>
        confirmar(quien, 'clientes', datos, previa.huella),
      ),
    );
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409, 409]);
    expect(
      await admin.cliente.count({ where: { empresaId: IDS.empresaI, numeroDocumento: RUC[2] } }),
    ).toBe(1);
  });

  it('actualiza por documento: las celdas vacías no cambian nada', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      ['ruc', RUC[0], 'Cliente Uno S.A.C.', 'Av. Nueva 9', null, 'Beto', null],
      ['RUC', RUC[1], 'Cliente Tres', null, null, null, null],
    ]);
    const { previa, resultado } = await importarOk(IDS.ines, 'clientes', datos);
    expect(estados(previa)).toEqual([
      [2, 'cambia', `RUC ${RUC[0]}`],
      [3, 'sin_cambios', `RUC ${RUC[1]}`],
    ]);
    expect(previa.filas[0]?.cambios).toEqual([
      'Dirección: Av. Uno 1 → Av. Nueva 9',
      'Contacto nuevo: Beto',
    ]);
    expect(resultado.resumen).toEqual({ nuevos: 0, cambian: 1, sinCambios: 1, errores: 0 });
    const uno = await admin.cliente.findFirstOrThrow({
      where: { empresaId: IDS.empresaI, numeroDocumento: RUC[0] },
      include: { contactos: { orderBy: { orden: 'asc' } } },
    });
    // El vendedor no cambió porque la celda estaba vacía.
    expect(uno).toMatchObject({ direccion: 'Av. Nueva 9', vendedorId: IDS.irma });
    expect(uno.contactos.map((c) => [c.nombre, c.orden])).toEqual([
      ['Ana', 0],
      ['Beto', 1],
    ]);
    expect(
      await admin.auditoria.findFirst({
        where: { empresaId: IDS.empresaI, entidadId: uno.id, accion: 'editar_cliente' },
        select: { valorAnterior: true, valorNuevo: true },
      }),
    ).toEqual({
      valorAnterior: { direccion: 'Av. Uno 1', contactos: 'Ana · 999 000 111' },
      valorNuevo: { direccion: 'Av. Nueva 9', contactos: 'Ana · 999 000 111; Beto' },
    });
  });

  it('todo o nada: con una fila con error no se guarda ninguna', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[3], 'Cliente Bueno', null, null, null, null],
      ['RUC', '20999998005', 'Cliente Malo', null, null, null, null],
    ]);
    const previa = await vistaPreviaOk(IDS.ivan, 'clientes', datos);
    expect(previa.resumen).toEqual({ nuevos: 1, cambian: 0, sinCambios: 0, errores: 1 });
    expect(previa.filas[1]?.errores).toEqual(['RUC no válido: revisa los dígitos']);
    expect(await confirmar(IDS.ivan, 'clientes', datos, previa.huella)).toMatchObject({
      estado: 400,
      cuerpo: { message: 'El archivo tiene filas con errores. Corrígelas y vuelve a revisarlo' },
    });
    expect(
      await admin.cliente.count({ where: { empresaId: IDS.empresaI, numeroDocumento: RUC[3] } }),
    ).toBe(0);
    expect(await admin.importacion.count({ where: { huella: previa.huella } })).toBe(0);
  });

  it('rechaza un archivo distinto al revisado, uno sin cambios y uno de más de 5 MB', async () => {
    const datos = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[3], 'Cliente X', null, null, null, null],
    ]);
    expect(await confirmar(IDS.ivan, 'clientes', datos, 'b'.repeat(64))).toMatchObject({
      estado: 400,
      cuerpo: { message: 'El archivo no es el que se revisó. Vuelve a revisarlo' },
    });

    const sinCambios = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[1], 'Cliente Tres', null, null, null, null],
      [],
    ]);
    const previa = await vistaPreviaOk(IDS.ivan, 'clientes', sinCambios);
    expect(await confirmar(IDS.ivan, 'clientes', sinCambios, previa.huella)).toMatchObject({
      estado: 400,
      cuerpo: { message: 'No hay nada que importar: ninguna fila trae cambios' },
    });

    expect(
      await vistaPrevia(IDS.ivan, 'clientes', Buffer.alloc(5 * 1024 * 1024 + 1)),
    ).toMatchObject({ estado: 413, cuerpo: { message: 'El archivo debe pesar como máximo 5 MB' } });
    expect(await vistaPrevia(IDS.ivan, 'clientes', Buffer.from('no es excel'))).toMatchObject({
      estado: 400,
      cuerpo: {
        message: 'No se pudo leer el archivo. Usa un Excel (.xlsx), por ejemplo la plantilla',
      },
    });
  });
});

describe('productos', () => {
  it('crea productos con código automático, presentaciones y categoría nueva', async () => {
    const datos = await excel([
      TITULOS_PRODUCTOS,
      [null, 'Ácido cítrico', 'Ácidos', 'kg', 'Balde: 20 kg; Sobre: 70 g'],
      [null, 'Alcohol', 'ácidos', 'L', 'Frasco: 250 ml'],
      [null, 'Guantes', null, 'unidad', null],
    ]);
    const { previa, resultado } = await importarOk(IDS.ivan, 'productos', datos);
    expect(previa.filas[0]?.avisos).toEqual(['Se creará la categoría Ácidos']);
    expect(resultado.resumen.nuevos).toBe(3);

    const productos = await admin.producto.findMany({
      where: { empresaId: IDS.empresaI },
      include: { categoria: true, presentaciones: { orderBy: { orden: 'asc' } } },
      orderBy: { codigo: 'asc' },
    });
    expect(
      productos.map((p) => [p.codigo, p.nombre, p.categoria?.nombre ?? null, p.unidadBase]),
    ).toEqual([
      ['P-00001', 'Ácido cítrico', 'Ácidos', 'kg'],
      ['P-00002', 'Alcohol', 'Ácidos', 'L'],
      ['P-00003', 'Guantes', null, 'unidad'],
    ]);
    expect(
      productos[0]?.presentaciones.map((p) => [p.nombre, p.cantidad.toFixed(), p.unidad]),
    ).toEqual([
      ['Balde', '20', 'kg'],
      ['Sobre', '70', 'g'],
    ]);
    expect(await admin.categoria.count({ where: { empresaId: IDS.empresaI } })).toBe(1);
    expect(
      await admin.auditoria.count({ where: { empresaId: IDS.empresaI, accion: 'crear_producto' } }),
    ).toBe(3);
  });

  it('el código sigue la misma numeración que las altas a mano', async () => {
    const creado = await pedir('/productos', {
      usuario: IDS.ivan,
      metodo: 'POST',
      cuerpo: { nombre: 'A mano', unidadBase: 'g' },
    });
    expect(creado.cuerpo).toMatchObject({ codigo: 'P-00004' });
    const { previa } = await importarOk(
      IDS.ivan,
      'productos',
      await excel([TITULOS_PRODUCTOS, [null, 'Del Excel', null, 'g', null]]),
    );
    expect(previa.resumen.nuevos).toBe(1);
    expect(
      await admin.producto.findFirst({
        where: { empresaId: IDS.empresaI, nombre: 'Del Excel' },
        select: { codigo: true },
      }),
    ).toEqual({ codigo: 'P-00005' });
  });

  it('con código actualiza ese producto; avisa nombres parecidos', async () => {
    const datos = await excel([
      TITULOS_PRODUCTOS,
      ['p-00001', 'Ácido cítrico', null, null, 'Balde: 20 kg; Sobre: 70 g; Saco: 25 kg'],
      [null, 'ACIDO CITRICO', null, 'kg', null],
      ['P-00099', 'No existe', null, null, null],
    ]);
    const previa = await vistaPreviaOk(IDS.ivan, 'productos', datos);
    expect(estados(previa)).toEqual([
      [2, 'cambia', 'P-00001'],
      [3, 'nuevo', null],
      [4, 'error', 'P-00099'],
    ]);
    expect(previa.filas[1]?.avisos).toEqual(['Se parece a P-00001 Ácido cítrico, que ya existe']);
    expect(previa.filas[2]?.errores).toEqual(['No existe el producto P-00099 en esta empresa']);

    const sinError = await excel([
      TITULOS_PRODUCTOS,
      ['p-00001', 'Ácido cítrico', null, null, 'Balde: 20 kg; Sobre: 70 g; Saco: 25 kg'],
    ]);
    await importarOk(IDS.ivan, 'productos', sinError);
    const producto = await admin.producto.findFirstOrThrow({
      where: { empresaId: IDS.empresaI, codigo: 'P-00001' },
      include: { categoria: true, presentaciones: { orderBy: { orden: 'asc' } } },
    });
    // La categoría y la unidad base no cambian porque las celdas estaban vacías.
    expect([producto.categoria?.nombre, producto.unidadBase]).toEqual(['Ácidos', 'kg']);
    expect(producto.presentaciones.map((p) => p.nombre)).toEqual(['Balde', 'Sobre', 'Saco']);
    expect(
      await admin.auditoria.findFirst({
        where: { entidadId: producto.id, accion: 'editar_producto' },
        select: { valorAnterior: true, valorNuevo: true },
      }),
    ).toEqual({
      valorAnterior: { presentaciones: 'Balde: 20 kg; Sobre: 70 g' },
      valorNuevo: { presentaciones: 'Balde: 20 kg; Sobre: 70 g; Saco: 25 kg' },
    });
  });

  it('aplica las conversiones aprobadas', async () => {
    const previa = await vistaPreviaOk(
      IDS.ivan,
      'productos',
      await excel([
        TITULOS_PRODUCTOS,
        [null, 'Uno', null, 'kg', 'Gotero: 5 ml'],
        [null, 'Dos', null, 'unidad', 'Media: 2,5 unidad'],
        [null, 'Tres', null, 'L', 'Vaso: 250 ml'],
      ]),
    );
    expect(previa.filas.map((f) => f.errores)).toEqual([
      ['Presentación Gotero: No se puede usar ml en un producto en kg'],
      ['Presentación Media: Las unidades van enteras'],
      [],
    ]);
  });
});

describe('aislamiento entre empresas', () => {
  it('otra empresa no ve ni cambia los productos ni los clientes de esta', async () => {
    // P-00005 existe en la empresa I; en la J no.
    const productos = await vistaPreviaOk(
      IDS.julia,
      'productos',
      await excel([TITULOS_PRODUCTOS, ['P-00005', 'Robado', null, null, null]]),
    );
    expect(productos.filas[0]?.errores).toEqual(['No existe el producto P-00005 en esta empresa']);

    // El mismo RUC en la empresa J es un cliente nuevo de J; el de I no cambia.
    const datos = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[0], 'Otro nombre', null, null, null, null],
    ]);
    const { previa } = await importarOk(IDS.julia, 'clientes', datos);
    expect(estados(previa)).toEqual([[2, 'nuevo', `RUC ${RUC[0]}`]]);
    expect(
      await admin.cliente.findFirst({
        where: { empresaId: IDS.empresaI, numeroDocumento: RUC[0] },
        select: { nombre: true },
      }),
    ).toEqual({ nombre: 'Cliente Uno S.A.C.' });

    // La huella es por empresa: el mismo archivo se puede importar en otra empresa,
    // pero J no ve las importaciones de I.
    const deI = await excel([
      TITULOS_CLIENTES,
      ['RUC', RUC[4], 'Solo de I', null, null, null, null],
    ]);
    await importarOk(IDS.ivan, 'clientes', deI);
    expect((await vistaPreviaOk(IDS.julia, 'clientes', deI)).yaImportado).toBeNull();
  });
});

// Va al final: llena la empresa J con 5000 productos.
describe('archivo grande', () => {
  it('importa 5000 productos de una vez, con códigos seguidos', async () => {
    const filas = Array.from({ length: 5000 }, (_, i) => [
      null,
      `Insumo ${String(i + 1)}`,
      `Grupo ${String(i % 10)}`,
      'kg',
      'Balde: 20 kg; Sobre: 70 g',
    ]);
    const inicio = Date.now();
    const { resultado } = await importarOk(
      IDS.julia,
      'productos',
      await excel([TITULOS_PRODUCTOS, ...filas]),
    );
    expect(resultado.resumen.nuevos).toBe(5000);
    expect(Date.now() - inicio).toBeLessThan(60_000);
    const codigos = await admin.producto.findMany({
      where: { empresaId: IDS.empresaJ },
      select: { codigo: true },
      orderBy: { codigo: 'asc' },
    });
    expect(codigos[0]?.codigo).toBe('P-00001');
    expect(codigos.at(-1)?.codigo).toBe('P-05000');
    expect(await admin.presentacion.count({ where: { empresaId: IDS.empresaJ } })).toBe(10_000);
    expect(await admin.categoria.count({ where: { empresaId: IDS.empresaJ } })).toBe(10);
  }, 90_000);
});
