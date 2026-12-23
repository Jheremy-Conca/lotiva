// Productos y categorías por HTTP, con PostgreSQL real. Permisos según la tabla aprobada (paso 2).
import {
  categoriaSchema,
  productoSchema,
  respuestaCategoriasSchema,
  respuestaProductosSchema,
} from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa M: Mía (Administradora), Nico (Encargado), Olga (Vendedora), Paco (Solo lectura).
// Empresa N: Nora (Administradora).
const IDS = {
  empresaM: '00000000-0000-4000-8000-0000000006e1',
  empresaN: '00000000-0000-4000-8000-0000000006e2',
  mia: '00000000-0000-4000-8000-0000000006a1',
  nico: '00000000-0000-4000-8000-0000000006b1',
  olga: '00000000-0000-4000-8000-0000000006c1',
  paco: '00000000-0000-4000-8000-0000000006d1',
  nora: '00000000-0000-4000-8000-0000000006f1',
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;

const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

function crear(quien: string, datos: object) {
  return pedir('/productos', { usuario: quien, metodo: 'POST', cuerpo: datos });
}

async function crearOk(quien: string, datos: object) {
  const respuesta = await crear(quien, datos);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return productoSchema.parse(respuesta.cuerpo);
}

async function editarOk(quien: string, id: string, datos: object) {
  const respuesta = await pedir(`/productos/${id}`, {
    usuario: quien,
    metodo: 'PUT',
    cuerpo: datos,
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return productoSchema.parse(respuesta.cuerpo);
}

async function listar(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/productos${consulta}`, { usuario: quien });
  expect(estado).toBe(200);
  return respuestaProductosSchema.parse(cuerpo);
}

async function crearCategoria(quien: string, nombre: string) {
  const respuesta = await pedir('/categorias', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { nombre },
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return categoriaSchema.parse(respuesta.cuerpo);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesM = await crearEmpresaConRoles(admin, {
    id: IDS.empresaM,
    ruc: '20999999961',
    razonSocial: 'Empresa Prueba M S.A.C.',
  });
  const rolesN = await crearEmpresaConRoles(admin, {
    id: IDS.empresaN,
    ruc: '20999999962',
    razonSocial: 'Empresa Prueba N S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.mia, correo: 'mia.productos@ejemplo.test', nombre: 'Mía Prueba' },
      { id: IDS.nico, correo: 'nico.productos@ejemplo.test', nombre: 'Nico Prueba' },
      { id: IDS.olga, correo: 'olga.productos@ejemplo.test', nombre: 'Olga Prueba' },
      { id: IDS.paco, correo: 'paco.productos@ejemplo.test', nombre: 'Paco Prueba' },
      { id: IDS.nora, correo: 'nora.productos@ejemplo.test', nombre: 'Nora Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaM, usuarioId: IDS.mia, rolId: rolesM.administrador },
      { empresaId: IDS.empresaM, usuarioId: IDS.nico, rolId: rolesM.encargado },
      { empresaId: IDS.empresaM, usuarioId: IDS.olga, rolId: rolesM.vendedor },
      { empresaId: IDS.empresaM, usuarioId: IDS.paco, rolId: rolesM.solo_lectura },
      { empresaId: IDS.empresaN, usuarioId: IDS.nora, rolId: rolesN.administrador },
    ],
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('permisos (tabla aprobada)', () => {
  it('Vendedor y Solo lectura ven productos y categorías, pero no los crean ni editan', async () => {
    for (const quien of [IDS.olga, IDS.paco]) {
      expect((await pedir('/productos', { usuario: quien })).estado).toBe(200);
      expect((await pedir('/categorias', { usuario: quien })).estado).toBe(200);
      expect(await crear(quien, { nombre: 'X', unidadBase: 'kg' })).toMatchObject(SIN_PERMISO);
      expect(
        await pedir('/categorias', { usuario: quien, metodo: 'POST', cuerpo: { nombre: 'X' } }),
      ).toMatchObject(SIN_PERMISO);
    }
  });

  it('Encargado y Administrador crean productos', async () => {
    await crearOk(IDS.nico, { nombre: 'De Nico', unidadBase: 'L' });
    await crearOk(IDS.mia, { nombre: 'De Mía', unidadBase: 'unidad' });
  });

  it('sin sesión no hay acceso', async () => {
    expect((await pedir('/productos')).estado).toBe(401);
    expect((await pedir('/categorias')).estado).toBe(401);
  });
});

describe('código automático', () => {
  it('numera P-00001, P-00002… por empresa, y otra empresa empieza en P-00001', async () => {
    const codigosM = (await listar(IDS.mia, '?estado=todos')).elementos.map((p) => p.codigo);
    expect(codigosM.sort()).toEqual(['P-00001', 'P-00002']);
    const deN = await crearOk(IDS.nora, { nombre: 'Primero de N', unidadBase: 'g' });
    expect(deN.codigo).toBe('P-00001');
  });

  it('diez altas simultáneas reciben códigos distintos y seguidos', async () => {
    const creados = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        crearOk(IDS.mia, { nombre: `Simultáneo ${String(i)}`, unidadBase: 'kg' }),
      ),
    );
    expect(creados.map((p) => p.codigo).sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `P-${String(i + 3).padStart(5, '0')}`),
    );
  });

  it('un alta rechazada no gasta número', async () => {
    const otraCategoria = await crearCategoria(IDS.nora, 'Solo de N');
    const fallida = await crear(IDS.mia, {
      nombre: 'Con categoría ajena',
      unidadBase: 'kg',
      categoriaId: otraCategoria.id,
    });
    expect(fallida.estado).toBe(400);
    expect((await crearOk(IDS.mia, { nombre: 'Siguiente', unidadBase: 'kg' })).codigo).toBe(
      'P-00013',
    );
  });

  it('el código no se puede cambiar al editar', async () => {
    const producto = await crearOk(IDS.mia, { nombre: 'Fijo', unidadBase: 'kg' });
    const editado = await editarOk(IDS.mia, producto.id, {
      codigo: 'P-99999',
      nombre: 'Fijo editado',
      unidadBase: 'kg',
    });
    expect(editado.codigo).toBe(producto.codigo);
  });
});

describe('unidades y presentaciones (ejemplos aprobados)', () => {
  it('guarda presentaciones y da su equivalente en la unidad base', async () => {
    const producto = await crearOk(IDS.nico, {
      nombre: 'Glicerina ficticia',
      unidadBase: 'kg',
      presentaciones: [
        { nombre: 'Balde 20 kg', cantidad: '20', unidad: 'kg' },
        { nombre: 'Sobre 70 g', cantidad: '70', unidad: 'g' },
        { nombre: 'Muestra 1 g', cantidad: '1', unidad: 'g' },
      ],
    });
    expect(
      producto.presentaciones.map((p) => [p.nombre, p.cantidad, p.unidad, p.cantidadBase]),
    ).toEqual([
      ['Balde 20 kg', '20', 'kg', '20'],
      ['Sobre 70 g', '70', 'g', '0.07'],
      ['Muestra 1 g', '1', 'g', '0.001'],
    ]);
  });

  it('250 ml en un producto en L son 0.25 L', async () => {
    const producto = await crearOk(IDS.nico, {
      nombre: 'Alcohol ficticio',
      unidadBase: 'L',
      presentaciones: [{ nombre: 'Frasco 250 ml', cantidad: '250', unidad: 'ml' }],
    });
    expect(producto.presentaciones[0]?.cantidadBase).toBe('0.25');
  });

  it('rechaza ml en un producto en kg y 2.5 en unidades', async () => {
    const enKg = await crear(IDS.nico, {
      nombre: 'Mal',
      unidadBase: 'kg',
      presentaciones: [{ nombre: 'Frasco', cantidad: '5', unidad: 'ml' }],
    });
    expect(enKg.estado).toBe(400);
    expect(JSON.stringify(enKg.cuerpo)).toContain('No se puede usar ml en un producto en kg');

    const media = await crear(IDS.nico, {
      nombre: 'Mal',
      unidadBase: 'unidad',
      presentaciones: [{ nombre: 'Caja', cantidad: '2.5', unidad: 'unidad' }],
    });
    expect(media.estado).toBe(400);
    expect(JSON.stringify(media.cuerpo)).toContain('Las unidades van enteras');
  });

  it('la base guarda la cantidad exacta, sin redondear', async () => {
    const producto = await crearOk(IDS.nico, {
      nombre: 'Esencia ficticia',
      unidadBase: 'kg',
      presentaciones: [{ nombre: 'Gotero', cantidad: '0,000125', unidad: 'kg' }],
    });
    const fila = await admin.presentacion.findFirstOrThrow({ where: { productoId: producto.id } });
    expect(fila.cantidad.toFixed()).toBe('0.000125');
    expect(producto.presentaciones[0]?.cantidad).toBe('0.000125');
  });
});

describe('editar y auditoría', () => {
  it('editar reemplaza las presentaciones y la auditoría guarda solo lo que cambió', async () => {
    const producto = await crearOk(IDS.nico, {
      nombre: 'Lanolina ficticia',
      unidadBase: 'kg',
      presentaciones: [{ nombre: 'Balde', cantidad: '20', unidad: 'kg' }],
    });
    const alta = await admin.auditoria.findFirstOrThrow({
      where: { entidadId: producto.id, accion: 'crear_producto' },
    });
    expect(alta).toMatchObject({ usuarioId: IDS.nico, empresaId: IDS.empresaM });
    expect(alta.valorNuevo).toMatchObject({
      codigo: producto.codigo,
      unidadBase: 'kg',
      presentaciones: 'Balde: 20 kg',
    });

    const editado = await editarOk(IDS.nico, producto.id, {
      nombre: 'Lanolina ficticia',
      unidadBase: 'g',
      presentaciones: [{ nombre: 'Frasco', cantidad: '500', unidad: 'g' }],
    });
    expect(editado.presentaciones.map((p) => p.nombre)).toEqual(['Frasco']);
    const cambio = await admin.auditoria.findFirstOrThrow({
      where: { entidadId: producto.id, accion: 'editar_producto' },
    });
    expect(cambio.valorAnterior).toEqual({ unidadBase: 'kg', presentaciones: 'Balde: 20 kg' });
    expect(cambio.valorNuevo).toEqual({ unidadBase: 'g', presentaciones: 'Frasco: 500 g' });
  });

  it('guardar sin cambios no escribe en la auditoría', async () => {
    const producto = await crearOk(IDS.nico, { nombre: 'Sin cambios', unidadBase: 'kg' });
    await editarOk(IDS.nico, producto.id, { nombre: 'Sin cambios', unidadBase: 'kg' });
    expect(
      await admin.auditoria.count({ where: { entidadId: producto.id, accion: 'editar_producto' } }),
    ).toBe(0);
  });

  it('desactivar lo saca de la lista de activos, con su registro', async () => {
    const producto = await crearOk(IDS.nico, { nombre: 'Para desactivar', unidadBase: 'kg' });
    const respuesta = await pedir(`/productos/${producto.id}/activo`, {
      usuario: IDS.nico,
      metodo: 'PUT',
      cuerpo: { activo: false },
    });
    expect(respuesta.estado).toBe(200);
    const activos = await listar(IDS.paco, '?busqueda=Para%20desactivar');
    expect(activos.total).toBe(0);
    const desactivados = await listar(IDS.paco, '?busqueda=Para%20desactivar&estado=desactivados');
    expect(desactivados.elementos.map((p) => p.id)).toEqual([producto.id]);
    expect(
      await admin.auditoria.findFirstOrThrow({
        where: { entidadId: producto.id, accion: 'desactivar' },
      }),
    ).toMatchObject({ valorAnterior: { activo: true }, valorNuevo: { activo: false } });
  });
});

describe('categorías', () => {
  it('el nombre no se repite en la empresa (sin importar mayúsculas)', async () => {
    await crearCategoria(IDS.mia, 'Aceites');
    const repetida = await pedir('/categorias', {
      usuario: IDS.mia,
      metodo: 'POST',
      cuerpo: { nombre: 'ACEITES' },
    });
    expect(repetida).toMatchObject({
      estado: 409,
      cuerpo: { message: 'Ya hay una categoría con ese nombre' },
    });
    // En otra empresa sí se puede.
    await crearCategoria(IDS.nora, 'Aceites');
  });

  it('dos altas simultáneas del mismo nombre guardan solo una', async () => {
    const respuestas = await Promise.all(
      Array.from({ length: 4 }, () =>
        pedir('/categorias', { usuario: IDS.mia, metodo: 'POST', cuerpo: { nombre: 'Ceras' } }),
      ),
    );
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409, 409, 409]);
  });

  it('filtra productos por categoría y cuenta sus productos activos', async () => {
    const [aceites] = respuestaCategoriasSchema
      .parse((await pedir('/categorias', { usuario: IDS.mia })).cuerpo)
      .filter((c) => c.nombre === 'Aceites');
    if (!aceites) throw new Error('Falta la categoría');
    await crearOk(IDS.mia, { nombre: 'Aceite ficticio', unidadBase: 'L', categoriaId: aceites.id });
    const lista = await listar(IDS.mia, `?categoriaId=${aceites.id}`);
    expect(lista.elementos.map((p) => [p.nombre, p.categoria?.nombre])).toEqual([
      ['Aceite ficticio', 'Aceites'],
    ]);
    const categorias = respuestaCategoriasSchema.parse(
      (await pedir('/categorias', { usuario: IDS.mia })).cuerpo,
    );
    expect(categorias.find((c) => c.id === aceites.id)?.productos).toBe(1);
  });

  it('una categoría desactivada ya no se puede asignar', async () => {
    const categoria = await crearCategoria(IDS.mia, 'Temporal');
    await pedir(`/categorias/${categoria.id}/activa`, {
      usuario: IDS.mia,
      metodo: 'PUT',
      cuerpo: { activa: false },
    });
    const respuesta = await crear(IDS.mia, {
      nombre: 'Con categoría inactiva',
      unidadBase: 'kg',
      categoriaId: categoria.id,
    });
    expect(respuesta).toMatchObject({
      estado: 400,
      cuerpo: { message: 'La categoría elegida no existe o está desactivada' },
    });
  });
});

describe('búsqueda', () => {
  it('busca por nombre o por código', async () => {
    expect((await listar(IDS.paco, '?busqueda=glicerina')).elementos.map((p) => p.nombre)).toEqual([
      'Glicerina ficticia',
    ]);
    expect((await listar(IDS.paco, '?busqueda=P-00001')).elementos.map((p) => p.codigo)).toEqual([
      'P-00001',
    ]);
  });
});

describe('una empresa no ve ni cambia productos de otra', () => {
  it('N no ve en su lista los productos de M', async () => {
    const lista = await listar(IDS.nora, '?estado=todos');
    expect(lista.elementos.map((p) => p.nombre)).toEqual(['Primero de N']);
  });

  it('N no puede abrir, editar ni desactivar un producto de M', async () => {
    const deM = await admin.producto.findFirstOrThrow({ where: { empresaId: IDS.empresaM } });
    expect((await pedir(`/productos/${deM.id}`, { usuario: IDS.nora })).estado).toBe(404);
    expect(
      (
        await pedir(`/productos/${deM.id}`, {
          usuario: IDS.nora,
          metodo: 'PUT',
          cuerpo: { nombre: 'Robado', unidadBase: 'kg' },
        })
      ).estado,
    ).toBe(404);
    expect(
      (
        await pedir(`/productos/${deM.id}/activo`, {
          usuario: IDS.nora,
          metodo: 'PUT',
          cuerpo: { activo: false },
        })
      ).estado,
    ).toBe(404);
    expect(await admin.producto.findUniqueOrThrow({ where: { id: deM.id } })).toMatchObject({
      nombre: deM.nombre,
      activo: deM.activo,
    });
  });

  it('N no ve ni renombra categorías de M', async () => {
    const deM = await admin.categoria.findFirstOrThrow({ where: { empresaId: IDS.empresaM } });
    const deN = respuestaCategoriasSchema.parse(
      (await pedir('/categorias', { usuario: IDS.nora })).cuerpo,
    );
    expect(deN.some((c) => c.id === deM.id)).toBe(false);
    expect(
      (
        await pedir(`/categorias/${deM.id}`, {
          usuario: IDS.nora,
          metodo: 'PUT',
          cuerpo: { nombre: 'Robada' },
        })
      ).estado,
    ).toBe(404);
  });

  it('en la base (RLS): sin filtrar por empresa, M solo ve lo suyo y no puede escribir en N', async () => {
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const contexto = { empresaId: IDS.empresaM, usuarioId: IDS.mia };
      const filas = await bd.enEmpresa(contexto, (tx) =>
        Promise.all([
          tx.producto.findMany(),
          tx.presentacion.findMany(),
          tx.categoria.findMany(),
          tx.numeracion.findMany(),
        ]),
      );
      for (const lista of filas) {
        expect(new Set(lista.map((f) => f.empresaId))).toEqual(new Set([IDS.empresaM]));
      }

      await expect(
        bd.enEmpresa(contexto, (tx) =>
          tx.producto.create({
            data: {
              empresaId: IDS.empresaN,
              codigo: 'P-00999',
              nombre: 'Intruso',
              unidadBase: 'kg',
            },
          }),
        ),
      ).rejects.toThrow(/row-level security/i);

      const deN = await admin.producto.findFirstOrThrow({ where: { empresaId: IDS.empresaN } });
      const cambiados = await bd.enEmpresa(contexto, (tx) =>
        tx.producto.updateMany({ where: { id: deN.id }, data: { nombre: 'Cambiado' } }),
      );
      expect(cambiados.count).toBe(0);
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
