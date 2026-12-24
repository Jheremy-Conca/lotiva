// Consultas de inventario (paso 4, tarea 4f): stock por producto y almacén, y lotes con su
// vencimiento. Todos los roles ven el stock; solo Administrador y Encargado ven costos.
// Aislamiento entre empresas (ejemplo aprobado 6).
import { diaEnLima, respuestaLotesSchema, respuestaStockSchema, sumarDias } from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('b51'),
  empresaQ: id('b52'),
  ada: id('b61'),
  alma: id('b62'),
  vito: id('b63'),
  zoe: id('b64'),
  principal: id('b71'),
  tienda: id('b72'),
  almacenQ: id('b73'),
  base: id('b81'),
  frasco: id('b82'),
  sinStock: id('b83'),
  productoQ: id('b84'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const hoy = diaEnLima(new Date());
const enDias = (dias: number) => sumarDias(hoy, dias);

async function inventario(almacenId: string, lineas: object[], quien: string = IDS.ada) {
  const { estado, cuerpo } = await pedir('/ajustes', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: {
      tipo: 'inventario_inicial',
      almacenId,
      idSolicitud: randomUUID(),
      motivo: 'Conteo físico',
      lineas,
    },
  });
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
}

async function stock(consulta = '', quien: string = IDS.ada) {
  const respuesta = await pedir(`/inventario/stock${consulta}`, { usuario: quien });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuestaStockSchema.parse(respuesta.cuerpo);
}

async function lotes(consulta = '', quien: string = IDS.ada) {
  const respuesta = await pedir(`/inventario/lotes${consulta}`, { usuario: quien });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuestaLotesSchema.parse(respuesta.cuerpo);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999996051',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999996052',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.stock@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.alma, correo: 'alma.stock@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.stock@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.zoe, correo: 'zoe.stock@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.ada, rolId: rolesP.administrador },
      { empresaId: IDS.empresaP, usuarioId: IDS.alma, rolId: rolesP.almacen },
      { empresaId: IDS.empresaP, usuarioId: IDS.vito, rolId: rolesP.vendedor },
      { empresaId: IDS.empresaQ, usuarioId: IDS.zoe, rolId: rolesQ.administrador },
    ],
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.principal, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
      { id: IDS.tienda, empresaId: IDS.empresaP, nombre: 'Tienda' },
      { id: IDS.almacenQ, empresaId: IDS.empresaQ, nombre: 'Almacén principal' },
    ],
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.base,
        empresaId: IDS.empresaP,
        codigo: 'P-00001',
        nombre: 'Base ficticia',
        unidadBase: 'kg',
      },
      {
        id: IDS.frasco,
        empresaId: IDS.empresaP,
        codigo: 'P-00002',
        nombre: 'Frasco ficticio',
        unidadBase: 'unidad',
      },
      {
        id: IDS.sinStock,
        empresaId: IDS.empresaP,
        codigo: 'P-00003',
        nombre: 'Cera sin stock',
        unidadBase: 'g',
      },
      {
        id: IDS.productoQ,
        empresaId: IDS.empresaQ,
        codigo: 'P-00001',
        nombre: 'Producto de Q',
        unidadBase: 'kg',
      },
    ],
  });
  prueba = await iniciarAppPrueba();

  // Base: lote A (10 kg a S/ 20, vence en 10 días) y B (15 kg a S/ 24, vencido ayer) en el
  // principal; lote T9 (5 kg a S/ 26.25, vence en 60 días) en la tienda. Frascos: 100 sin
  // vencimiento en el principal. Q: 7 kg.
  await inventario(IDS.principal, [
    {
      productoId: IDS.base,
      cantidad: '10',
      lote: 'A',
      vencimiento: enDias(10),
      costoUnitario: '20',
    },
    {
      productoId: IDS.base,
      cantidad: '15',
      lote: 'B',
      vencimiento: enDias(-1),
      costoUnitario: '24',
    },
    { productoId: IDS.frasco, cantidad: '100', lote: 'F', costoUnitario: '1.5' },
  ]);
  await inventario(IDS.tienda, [
    {
      productoId: IDS.base,
      cantidad: '5',
      lote: 'T9',
      vencimiento: enDias(60),
      costoUnitario: '26.25',
    },
  ]);
  await inventario(
    IDS.almacenQ,
    [{ productoId: IDS.productoQ, cantidad: '7', lote: 'Q', costoUnitario: '10' }],
    IDS.zoe,
  );
});

afterAll(async () => {
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.ajusteLinea.deleteMany({ where: { empresaId } });
  await admin.ajuste.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Stock por producto', () => {
  it('suma los almacenes, con el costo promedio y el valor del stock (ejemplo 1)', async () => {
    const respuesta = await stock();
    expect(respuesta).toMatchObject({ total: 2, pagina: 1 });
    expect(respuesta.elementos).toEqual([
      {
        producto: { id: IDS.base, codigo: 'P-00001', descripcion: 'Base ficticia', unidad: 'kg' },
        cantidad: '30',
        almacenes: [
          { id: IDS.principal, nombre: 'Almacén principal', cantidad: '25' },
          { id: IDS.tienda, nombre: 'Tienda', cantidad: '5' },
        ],
        // (10 × 20 + 15 × 24 + 5 × 26.25) / 30 = 23.0417
        costoPromedio: '23.0417',
        valor: '691.25',
      },
      {
        producto: {
          id: IDS.frasco,
          codigo: 'P-00002',
          descripcion: 'Frasco ficticio',
          unidad: 'unidad',
        },
        cantidad: '100',
        almacenes: [{ id: IDS.principal, nombre: 'Almacén principal', cantidad: '100' }],
        costoPromedio: '1.5000',
        valor: '150.00',
      },
    ]);
  });

  it('filtra por almacén y busca por código o nombre', async () => {
    const tienda = await stock(`?almacenId=${IDS.tienda}`);
    expect(tienda.elementos).toHaveLength(1);
    expect(tienda.elementos[0]).toMatchObject({
      cantidad: '5',
      almacenes: [{ nombre: 'Tienda', cantidad: '5' }],
      valor: '115.21',
    });
    expect((await stock('?busqueda=frasco')).elementos.map((e) => e.producto.codigo)).toEqual([
      'P-00002',
    ]);
    expect((await stock('?busqueda=p-00001')).total).toBe(1);
    expect((await stock('?busqueda=cera')).total).toBe(0);
  });

  it('Almacén y Vendedor ven el stock sin costos', async () => {
    for (const quien of [IDS.alma, IDS.vito]) {
      const respuesta = await stock('', quien);
      expect(respuesta.total).toBe(2);
      expect(respuesta.elementos.every((e) => e.costoPromedio === null && e.valor === null)).toBe(
        true,
      );
    }
  });
});

describe('Lotes y vencimientos', () => {
  it('ordena por vencimiento (los sin fecha al final) y marca vencidos y por vencer', async () => {
    const respuesta = await lotes();
    expect(
      respuesta.elementos.map((l) => [l.lote, l.almacen.nombre, l.cantidad, l.estado, l.dias]),
    ).toEqual([
      ['B', 'Almacén principal', '15', 'vencido', -1],
      ['A', 'Almacén principal', '10', 'por_vencer', 10],
      ['T9', 'Tienda', '5', 'vigente', 60],
      ['F', 'Almacén principal', '100', 'sin_vencimiento', null],
    ]);
    expect(respuesta.elementos[0]).toMatchObject({
      producto: { codigo: 'P-00001', unidad: 'kg' },
      vencimiento: enDias(-1),
    });
  });

  it('filtra vencidos, por vencer en 30 o 90 días, por almacén y por búsqueda', async () => {
    const codigos = async (consulta: string) =>
      (await lotes(consulta)).elementos.map((l) => l.lote);
    expect(await codigos('?vence=vencidos')).toEqual(['B']);
    expect(await codigos('?vence=30')).toEqual(['A']);
    expect(await codigos('?vence=90')).toEqual(['A', 'T9']);
    expect(await codigos(`?almacenId=${IDS.tienda}`)).toEqual(['T9']);
    expect(await codigos('?busqueda=frasco')).toEqual(['F']);
    expect(await codigos('?busqueda=t9')).toEqual(['T9']);
  });

  it('un lote que se quedó sin stock ya no aparece', async () => {
    const { estado } = await pedir('/ajustes', {
      usuario: IDS.ada,
      metodo: 'POST',
      cuerpo: {
        tipo: 'merma',
        almacenId: IDS.tienda,
        idSolicitud: randomUUID(),
        motivo: 'Envase roto',
        lineas: [{ productoId: IDS.base, cantidad: '5', lote: 'T9' }],
      },
    });
    expect(estado).toBe(201);
    expect((await lotes()).elementos.map((l) => l.lote)).toEqual(['B', 'A', 'F']);
    expect((await stock(`?almacenId=${IDS.tienda}`)).total).toBe(0);
    const base = (await stock()).elementos[0];
    expect(base?.almacenes.map((a) => a.nombre)).toEqual(['Almacén principal']);
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q solo ve su stock y sus lotes, aunque pida un almacén de P', async () => {
    const deQ = await stock('', IDS.zoe);
    expect(deQ.elementos.map((e) => e.producto.descripcion)).toEqual(['Producto de Q']);
    expect((await stock(`?almacenId=${IDS.principal}`, IDS.zoe)).total).toBe(0);
    expect((await lotes('', IDS.zoe)).elementos.map((l) => l.lote)).toEqual(['Q']);
    expect((await lotes(`?almacenId=${IDS.principal}`, IDS.zoe)).total).toBe(0);
  });
});
