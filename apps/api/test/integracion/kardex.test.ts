// Kardex (paso 4, tarea 4f): movimientos de un producto con sus saldos, del más reciente al
// más antiguo, con filtros. Todos los roles lo ven; solo Administrador y Encargado ven
// costos. Aislamiento entre empresas (ejemplo aprobado 6).
import { diaEnLima, respuestaKardexSchema, sumarDias } from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('d51'),
  empresaQ: id('d52'),
  ada: id('d61'),
  vito: id('d62'),
  zoe: id('d63'),
  principal: id('d71'),
  tienda: id('d72'),
  almacenQ: id('d73'),
  base: id('d81'),
  productoQ: id('d82'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const hoy = diaEnLima(new Date());

async function crear(ruta: string, cuerpo: object, quien: string = IDS.ada) {
  const respuesta = await pedir(ruta, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { idSolicitud: randomUUID(), ...cuerpo },
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
}

async function kardex(consulta: string, quien: string = IDS.ada) {
  const respuesta = await pedir(`/inventario/kardex?productoId=${IDS.base}${consulta}`, {
    usuario: quien,
  });
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(200);
  return respuestaKardexSchema.parse(respuesta.cuerpo);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999996061',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999996062',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.kardex@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.vito, correo: 'vito.kardex@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.zoe, correo: 'zoe.kardex@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.ada, rolId: rolesP.administrador },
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
        id: IDS.productoQ,
        empresaId: IDS.empresaQ,
        codigo: 'P-00001',
        nombre: 'Producto de Q',
        unidadBase: 'kg',
      },
    ],
  });
  prueba = await iniciarAppPrueba();

  // Ejemplo aprobado 1: 10 kg a S/ 20 y luego 15 kg a S/ 24 → promedio 22.40. Después, 4 kg
  // del lote A pasan a la tienda y allí se registra 1 kg de merma, al promedio.
  await crear('/ajustes', {
    tipo: 'inventario_inicial',
    almacenId: IDS.principal,
    motivo: 'Conteo físico',
    lineas: [{ productoId: IDS.base, cantidad: '10', lote: 'A', costoUnitario: '20' }],
  });
  await crear('/ajustes', {
    tipo: 'entrada',
    almacenId: IDS.principal,
    motivo: 'Sobrante',
    lineas: [{ productoId: IDS.base, cantidad: '15', lote: 'B', costoUnitario: '24' }],
  });
  await crear('/transferencias', {
    origenId: IDS.principal,
    destinoId: IDS.tienda,
    lineas: [{ productoId: IDS.base, cantidad: '4', lote: 'A' }],
  });
  await crear('/ajustes', {
    tipo: 'merma',
    almacenId: IDS.tienda,
    motivo: 'Envase roto',
    lineas: [{ productoId: IDS.base, cantidad: '1', lote: 'A' }],
  });
  await crear(
    '/ajustes',
    {
      tipo: 'inventario_inicial',
      almacenId: IDS.almacenQ,
      motivo: 'Conteo físico',
      lineas: [{ productoId: IDS.productoQ, cantidad: '7', lote: 'Q', costoUnitario: '10' }],
    },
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
  await admin.transferenciaLinea.deleteMany({ where: { empresaId } });
  await admin.transferencia.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Kardex de un producto', () => {
  it('lista del más reciente al más antiguo, con saldos, costos y documento', async () => {
    const respuesta = await kardex('');
    expect(respuesta).toMatchObject({
      producto: { id: IDS.base, codigo: 'P-00001', descripcion: 'Base ficticia', unidad: 'kg' },
      total: 5,
      pagina: 1,
    });
    expect(
      respuesta.elementos.map((m) => [
        m.tipo,
        m.almacen.nombre,
        m.lote.codigo,
        m.cantidad,
        m.saldoLote,
        m.saldoProducto,
        m.costoUnitario,
        m.costoTotal,
        m.costoPromedio,
        m.documento.tipo,
        m.documento.numero,
      ]),
    ).toEqual([
      // 1 kg de merma al promedio: S/ 22.40. Queda 3 kg del lote A en la tienda; 24 kg en total.
      [
        'merma',
        'Tienda',
        'A',
        '-1',
        '3',
        '24',
        '22.4000',
        '-22.40',
        '22.4000',
        'ajuste',
        'AJ-00000003',
      ],
      // La transferencia sale y entra al promedio: el total vuelve a 25 kg y el promedio no cambia.
      [
        'transferencia_entrada',
        'Tienda',
        'A',
        '4',
        '4',
        '25',
        '22.4000',
        '89.60',
        '22.4000',
        'transferencia',
        'TR-00000001',
      ],
      [
        'transferencia_salida',
        'Almacén principal',
        'A',
        '-4',
        '6',
        '21',
        '22.4000',
        '-89.60',
        '22.4000',
        'transferencia',
        'TR-00000001',
      ],
      // Ejemplo 1: (10 × 20 + 15 × 24) / 25 = 22.40.
      [
        'ajuste_entrada',
        'Almacén principal',
        'B',
        '15',
        '15',
        '25',
        '24.0000',
        '360.00',
        '22.4000',
        'ajuste',
        'AJ-00000002',
      ],
      [
        'inventario_inicial',
        'Almacén principal',
        'A',
        '10',
        '10',
        '10',
        '20.0000',
        '200.00',
        '20.0000',
        'ajuste',
        'AJ-00000001',
      ],
    ]);
    expect(respuesta.elementos[0]).toMatchObject({
      usuario: 'Ada Prueba',
      motivo: 'Envase roto',
      lote: { codigo: 'A', vencimiento: null },
    });
  });

  it('filtra por almacén, lote, tipo y fechas', async () => {
    const tipos = async (consulta: string) => (await kardex(consulta)).elementos.map((m) => m.tipo);
    expect(await tipos(`&almacenId=${IDS.tienda}`)).toEqual(['merma', 'transferencia_entrada']);
    expect(await tipos('&lote=b')).toEqual(['ajuste_entrada']);
    expect(await tipos('&tipo=transferencia_salida')).toEqual(['transferencia_salida']);
    expect(await tipos(`&desde=${hoy}&hasta=${hoy}`)).toHaveLength(5);
    expect(await tipos(`&hasta=${sumarDias(hoy, -1)}`)).toEqual([]);
    expect(await tipos(`&desde=${sumarDias(hoy, 1)}`)).toEqual([]);
  });

  it('pagina en el servidor', async () => {
    const segunda = await kardex('&pagina=2');
    expect(segunda).toMatchObject({ total: 5, pagina: 2, elementos: [] });
  });

  it('valida el filtro', async () => {
    const sinProducto = await pedir('/inventario/kardex', { usuario: IDS.ada });
    expect(sinProducto.estado).toBe(400);
    const alReves = await pedir(
      `/inventario/kardex?productoId=${IDS.base}&desde=${hoy}&hasta=${sumarDias(hoy, -1)}`,
      { usuario: IDS.ada },
    );
    expect(alReves.estado).toBe(400);
  });

  it('un vendedor ve los movimientos y saldos, pero no los costos', async () => {
    const respuesta = await kardex('', IDS.vito);
    expect(respuesta.total).toBe(5);
    expect(respuesta.elementos[0]).toMatchObject({ cantidad: '-1', saldoProducto: '24' });
    expect(
      respuesta.elementos.every(
        (m) => m.costoUnitario === null && m.costoTotal === null && m.costoPromedio === null,
      ),
    ).toBe(true);
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q no ve el kardex de un producto de P', async () => {
    const respuesta = await pedir(`/inventario/kardex?productoId=${IDS.base}`, {
      usuario: IDS.zoe,
    });
    expect(respuesta.estado).toBe(404);
    const propio = await pedir(`/inventario/kardex?productoId=${IDS.productoQ}`, {
      usuario: IDS.zoe,
    });
    expect(respuesta.estado).toBe(404);
    expect(respuestaKardexSchema.parse(propio.cuerpo).elementos.map((m) => m.cantidad)).toEqual([
      '7',
    ]);
  });

  it('P no ve movimientos de Q aunque pida su producto', async () => {
    const respuesta = await pedir(`/inventario/kardex?productoId=${IDS.productoQ}`, {
      usuario: IDS.ada,
    });
    expect(respuesta.estado).toBe(404);
  });
});
