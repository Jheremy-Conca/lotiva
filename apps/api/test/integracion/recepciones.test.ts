// Recepción de compras (paso 4, tarea 4c), con PostgreSQL real. Ejemplos aprobados:
// 1 (costo promedio), 3 (stock con operaciones simultáneas), 4 (unidades) y 6 (aislamiento).
// Permisos según la tabla aprobada: reciben Administrador, Encargado y Almacén; solo
// Administrador y Encargado ven costos y anulan.
import {
  ordenCompraSchema,
  ordenPorRecibirSchema,
  recepcionSchema,
  respuestaOrdenesPorRecibirSchema,
  respuestaRecepcionesSchema,
  type OrdenCompra,
  type Recepcion,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa M: Ada (Administradora), Eva (Encargada), Alma (Almacén), Vito (Vendedor) y
// Lea (Solo lectura). Empresa N: Zoe (Administradora).
const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaM: id('e01'),
  empresaN: id('e02'),
  ada: id('e11'),
  eva: id('e12'),
  alma: id('e13'),
  vito: id('e14'),
  lea: id('e15'),
  zoe: id('e16'),
  proveedor: id('e21'),
  proveedorN: id('e23'),
  almacen: id('e31'),
  almacenN: id('e33'),
  kilos: id('e41'),
  gramos: id('e42'),
  unidades: id('e43'),
  productoN: id('e44'),
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const mensaje = (cuerpo: unknown) => (cuerpo as { message?: unknown }).message;

interface LineaOrden {
  productoId: string;
  unidad: string;
  cantidad: string;
  precio: string;
}

/** Crea y emite una orden de compra (Ada). */
async function ordenEmitida(
  lineas: LineaOrden[],
  moneda: { moneda: 'PEN' | 'USD'; tipoCambio: string } = { moneda: 'PEN', tipoCambio: '' },
  emitir = true,
): Promise<OrdenCompra> {
  const creada = await pedir('/ordenes-compra', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: {
      proveedorId: IDS.proveedor,
      almacenId: IDS.almacen,
      ...moneda,
      fechaEntrega: '',
      condicionPago: '',
      notas: '',
      lineas,
    },
  });
  expect(creada.estado, JSON.stringify(creada.cuerpo)).toBe(201);
  const orden = ordenCompraSchema.parse(creada.cuerpo);
  if (!emitir) return orden;
  const emitida = await pedir(`/ordenes-compra/${orden.id}/emitir`, {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { actualizadoEn: orden.actualizadoEn },
  });
  expect(emitida.estado).toBe(200);
  return ordenCompraSchema.parse(emitida.cuerpo);
}

interface LineaRecibida {
  linea?: number;
  cantidad: string;
  lote: string;
  vencimiento?: string;
}

function cuerpoRecepcion(
  orden: OrdenCompra,
  lineas: LineaRecibida[],
  extra: Record<string, unknown> = {},
) {
  return {
    ordenId: orden.id,
    idSolicitud: randomUUID(),
    factura: 'F001-100',
    guia: '',
    tipoCambio: '',
    notas: '',
    lineas: lineas.map((l) => ({
      lineaOrdenId: orden.lineas[l.linea ?? 0]?.id,
      cantidad: l.cantidad,
      lote: l.lote,
      vencimiento: l.vencimiento ?? '',
    })),
    ...extra,
  };
}

async function recibir(quien: string, cuerpo: object) {
  return pedir('/recepciones', { usuario: quien, metodo: 'POST', cuerpo });
}

async function recibirOk(
  quien: string,
  orden: OrdenCompra,
  lineas: LineaRecibida[],
  extra: Record<string, unknown> = {},
): Promise<Recepcion> {
  const { estado, cuerpo } = await recibir(quien, cuerpoRecepcion(orden, lineas, extra));
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return recepcionSchema.parse(cuerpo);
}

async function anular(quien: string, recepcion: { id: string }, motivo = 'Error de digitación') {
  return pedir(`/recepciones/${recepcion.id}/anular`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { motivo },
  });
}

async function ordenActual(orden: { id: string }): Promise<OrdenCompra> {
  const { cuerpo } = await pedir(`/ordenes-compra/${orden.id}`, { usuario: IDS.ada });
  return ordenCompraSchema.parse(cuerpo);
}

const texto = (valor: { toFixed(): string }) => valor.toFixed();

/** Stock y costo promedio del producto, y stock de cada lote, leídos directo de la base. */
async function stock(productoId: string) {
  const costo = await admin.costoProducto.findUnique({
    where: { empresaId_productoId: { empresaId: IDS.empresaM, productoId } },
  });
  const existencias = await admin.existencia.findMany({
    where: { productoId },
    select: { cantidad: true, lote: { select: { codigo: true } } },
    orderBy: { ingresadoEn: 'asc' },
  });
  return {
    cantidad: costo ? texto(costo.cantidad) : null,
    promedio: costo ? costo.costoPromedio.toFixed(4) : null,
    lotes: Object.fromEntries(existencias.map((e) => [e.lote.codigo, texto(e.cantidad)])),
  };
}

async function kardex(productoId: string) {
  const movimientos = await admin.movimiento.findMany({
    where: { productoId },
    orderBy: { secuencia: 'asc' },
    select: {
      tipo: true,
      cantidad: true,
      costoUnitario: true,
      costoTotal: true,
      saldoLote: true,
      saldoProducto: true,
      costoPromedio: true,
      lote: { select: { codigo: true } },
    },
  });
  return movimientos.map((m) => ({
    tipo: m.tipo,
    lote: m.lote.codigo,
    cantidad: texto(m.cantidad),
    costoUnitario: m.costoUnitario.toFixed(4),
    costoTotal: m.costoTotal.toFixed(2),
    saldoLote: texto(m.saldoLote),
    saldoProducto: texto(m.saldoProducto),
    costoPromedio: m.costoPromedio.toFixed(4),
  }));
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesM = await crearEmpresaConRoles(admin, {
    id: IDS.empresaM,
    ruc: '20999996011',
    razonSocial: 'Empresa Prueba M S.A.C.',
  });
  const rolesN = await crearEmpresaConRoles(admin, {
    id: IDS.empresaN,
    ruc: '20999996012',
    razonSocial: 'Empresa Prueba N S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.recepcion@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.eva, correo: 'eva.recepcion@ejemplo.test', nombre: 'Eva Prueba' },
      { id: IDS.alma, correo: 'alma.recepcion@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.recepcion@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.recepcion@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.recepcion@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaM, usuarioId: IDS.ada, rolId: rolesM.administrador },
      { empresaId: IDS.empresaM, usuarioId: IDS.eva, rolId: rolesM.encargado },
      { empresaId: IDS.empresaM, usuarioId: IDS.alma, rolId: rolesM.almacen },
      { empresaId: IDS.empresaM, usuarioId: IDS.vito, rolId: rolesM.vendedor },
      { empresaId: IDS.empresaM, usuarioId: IDS.lea, rolId: rolesM.solo_lectura },
      { empresaId: IDS.empresaN, usuarioId: IDS.zoe, rolId: rolesN.administrador },
    ],
  });
  await admin.proveedor.createMany({
    data: [
      {
        id: IDS.proveedor,
        empresaId: IDS.empresaM,
        tipoDocumento: 'ruc',
        numeroDocumento: '20600000005',
        nombre: 'Insumos Ficticios SAC',
      },
      {
        id: IDS.proveedorN,
        empresaId: IDS.empresaN,
        tipoDocumento: 'ruc',
        numeroDocumento: '20600000013',
        nombre: 'Proveedor de N',
      },
    ],
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.almacen, empresaId: IDS.empresaM, nombre: 'Almacén principal' },
      { id: IDS.almacenN, empresaId: IDS.empresaN, nombre: 'Almacén principal' },
    ],
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.kilos,
        empresaId: IDS.empresaM,
        codigo: 'P-00001',
        nombre: 'Base ficticia',
        unidadBase: 'kg',
      },
      {
        id: IDS.gramos,
        empresaId: IDS.empresaM,
        codigo: 'P-00002',
        nombre: 'Activo ficticio',
        unidadBase: 'g',
      },
      {
        id: IDS.unidades,
        empresaId: IDS.empresaM,
        codigo: 'P-00003',
        nombre: 'Frasco ficticio',
        unidadBase: 'unidad',
      },
      {
        id: IDS.productoN,
        empresaId: IDS.empresaN,
        codigo: 'P-00001',
        nombre: 'Producto de N',
        unidadBase: 'kg',
      },
    ],
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza sin órdenes, recepciones, stock ni numeración.
  const empresaId = { in: [IDS.empresaM, IDS.empresaN] };
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.recepcionLinea.deleteMany({ where: { empresaId } });
  await admin.recepcion.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await admin.ordenCompraLinea.deleteMany({ where: { empresaId } });
  await admin.ordenCompra.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Costo promedio (ejemplo aprobado 1)', () => {
  it('10 kg a S/ 20, 15 kg a S/ 24 y 5 kg a US$ 7 (TC 3.750) dejan S/ 23.0417', async () => {
    const primera = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    await recibirOk(IDS.ada, primera, [{ cantidad: '10', lote: 'A', vencimiento: '2027-06-30' }]);
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '10',
      promedio: '20.0000',
      lotes: { A: '10' },
    });

    const segunda = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '15', precio: '24' },
    ]);
    await recibirOk(IDS.ada, segunda, [{ cantidad: '15', lote: 'B', vencimiento: '2027-03-31' }]);
    expect((await stock(IDS.kilos)).promedio).toBe('22.4000');

    // La orden dice 3.700; el costo usa el tipo de cambio de la recepción.
    const tercera = await ordenEmitida(
      [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '5', precio: '7' }],
      { moneda: 'USD', tipoCambio: '3.700' },
    );
    const recepcion = await recibirOk(IDS.ada, tercera, [{ cantidad: '5', lote: 'C' }], {
      tipoCambio: '3.750',
    });
    expect(recepcion).toMatchObject({
      moneda: 'USD',
      tipoCambio: '3.75',
      costoTotal: '131.25',
      lineas: [{ precio: '7', costoUnitario: '26.25', costoTotal: '131.25', cantidadBase: '5' }],
    });
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '30',
      promedio: '23.0417',
      lotes: { A: '10', B: '15', C: '5' },
    });
    expect(await kardex(IDS.kilos)).toEqual([
      {
        tipo: 'ingreso_compra',
        lote: 'A',
        cantidad: '10',
        costoUnitario: '20.0000',
        costoTotal: '200.00',
        saldoLote: '10',
        saldoProducto: '10',
        costoPromedio: '20.0000',
      },
      {
        tipo: 'ingreso_compra',
        lote: 'B',
        cantidad: '15',
        costoUnitario: '24.0000',
        costoTotal: '360.00',
        saldoLote: '15',
        saldoProducto: '25',
        costoPromedio: '22.4000',
      },
      {
        tipo: 'ingreso_compra',
        lote: 'C',
        cantidad: '5',
        costoUnitario: '26.2500',
        costoTotal: '131.25',
        saldoLote: '5',
        saldoProducto: '30',
        costoPromedio: '23.0417',
      },
    ]);
  });

  it('en dólares sin tipo de cambio en la recepción usa el de la orden', async () => {
    const orden = await ordenEmitida(
      [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '5', precio: '7' }],
      { moneda: 'USD', tipoCambio: '3.700' },
    );
    const recepcion = await recibirOk(IDS.ada, orden, [{ cantidad: '5', lote: 'C' }]);
    expect(recepcion).toMatchObject({ tipoCambio: '3.7', lineas: [{ costoUnitario: '25.9' }] });
  });

  it('dos recepciones a la vez del mismo producto suman bien el stock y el promedio', async () => {
    const [a, b] = await Promise.all([
      ordenEmitida([{ productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' }]),
      ordenEmitida([{ productoId: IDS.kilos, unidad: 'kg', cantidad: '15', precio: '24' }]),
    ]);
    const resultados = await Promise.all([
      recibir(IDS.ada, cuerpoRecepcion(a, [{ cantidad: '10', lote: 'A' }])),
      recibir(IDS.eva, cuerpoRecepcion(b, [{ cantidad: '15', lote: 'B' }])),
    ]);
    expect(resultados.map((r) => r.estado)).toEqual([201, 201]);
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '25',
      promedio: '22.4000',
      lotes: expect.objectContaining({ A: '10', B: '15' }) as unknown,
    });
    const saldos = (await kardex(IDS.kilos)).map((m) => m.saldoProducto);
    expect(saldos.at(-1)).toBe('25');
  });
});

describe('Unidades (ejemplo aprobado 4)', () => {
  it('2 kg a S/ 3,100 el kg de un producto en g entran como 2,000 g a S/ 3.10 el g', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.gramos, unidad: 'kg', cantidad: '2', precio: '3100' },
    ]);
    const recepcion = await recibirOk(IDS.ada, orden, [
      { cantidad: '2', lote: 'G-1', vencimiento: '2028-01-31' },
    ]);
    expect(recepcion.lineas).toEqual([
      {
        productoId: IDS.gramos,
        codigo: 'P-00002',
        descripcion: 'Activo ficticio',
        unidad: 'kg',
        cantidad: '2',
        unidadProducto: 'g',
        cantidadBase: '2000',
        lote: 'G-1',
        vencimiento: '2028-01-31',
        precio: '3100',
        costoUnitario: '3.1',
        costoTotal: '6200.00',
      },
    ]);
    expect(await stock(IDS.gramos)).toEqual({
      cantidad: '2000',
      promedio: '3.1000',
      lotes: { 'G-1': '2000' },
    });
  });

  it('rechaza unidades con decimales', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.unidades, unidad: 'unidad', cantidad: '10', precio: '2' },
    ]);
    const { estado, cuerpo } = await recibir(
      IDS.ada,
      cuerpoRecepcion(orden, [{ cantidad: '1.5', lote: 'U' }]),
    );
    expect([estado, mensaje(cuerpo)]).toEqual([400, 'Línea 1: Las unidades van enteras']);
  });
});

describe('Recibir una orden', () => {
  it('parcial y luego completa, en dos lotes; la orden cambia de estado', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const primera = await recibirOk(IDS.ada, orden, [
      { cantidad: '4', lote: 'a-1', vencimiento: '2027-06-30' },
    ]);
    expect(primera).toMatchObject({
      numero: 'RC-00000001',
      estado: 'registrada',
      orden: { id: orden.id, numero: orden.numero },
      proveedor: { id: IDS.proveedor, nombre: 'Insumos Ficticios SAC' },
      almacen: { id: IDS.almacen, nombre: 'Almacén principal' },
      factura: 'F001-100',
      guia: null,
      moneda: 'PEN',
      tipoCambio: null,
      lineas: [{ lote: 'A-1', cantidad: '4' }],
      costoTotal: '80.00',
      creadaPor: { id: IDS.ada, nombre: 'Ada Prueba' },
      anulacion: null,
    });
    let actual = await ordenActual(orden);
    expect([actual.estado, actual.lineas[0]?.cantidadRecibida]).toEqual(['recibida_parcial', '4']);

    const demasiado = await recibir(
      IDS.ada,
      cuerpoRecepcion(orden, [{ cantidad: '7', lote: 'B' }]),
    );
    expect([demasiado.estado, mensaje(demasiado.cuerpo)]).toEqual([
      400,
      'Línea 1: de P-00001 falta recibir 6 kg; no se puede recibir 7 kg',
    ]);

    const segunda = await recibirOk(IDS.ada, orden, [
      { cantidad: '2', lote: 'A-1', vencimiento: '2027-06-30' },
      { cantidad: '4', lote: 'B-1', vencimiento: '2027-12-31' },
    ]);
    expect(segunda.numero).toBe('RC-00000002');
    actual = await ordenActual(orden);
    expect([actual.estado, actual.lineas[0]?.cantidadRecibida]).toEqual(['recibida', '10']);
    // El mismo lote suma en su fila; uno nuevo tiene la suya.
    expect((await stock(IDS.kilos)).lotes).toEqual({ 'A-1': '6', 'B-1': '4' });
    expect(await admin.lote.count({ where: { productoId: IDS.kilos } })).toBe(2);

    const otra = await recibir(IDS.ada, cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'C' }]));
    expect([otra.estado, mensaje(otra.cuerpo)]).toEqual([
      409,
      'Solo se reciben órdenes emitidas: esta orden está recibida',
    ]);
  });

  it('rechaza un borrador, una línea de otra orden y un lote con otro vencimiento', async () => {
    const borrador = await ordenEmitida(
      [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' }],
      undefined,
      false,
    );
    const enBorrador = await recibir(
      IDS.ada,
      cuerpoRecepcion(borrador, [{ cantidad: '1', lote: 'A' }]),
    );
    expect([enBorrador.estado, mensaje(enBorrador.cuerpo)]).toEqual([
      409,
      'Solo se reciben órdenes emitidas: esta orden está borrador',
    ]);

    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const ajena = await recibir(IDS.ada, {
      ...cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'A' }]),
      lineas: [{ lineaOrdenId: borrador.lineas[0]?.id, cantidad: '1', lote: 'A', vencimiento: '' }],
    });
    expect([ajena.estado, mensaje(ajena.cuerpo)]).toEqual([
      400,
      'Línea 1: no es una línea de esta orden de compra',
    ]);

    await recibirOk(IDS.ada, orden, [{ cantidad: '1', lote: 'A', vencimiento: '2027-06-30' }]);
    const otroVencimiento = await recibir(
      IDS.ada,
      cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'a', vencimiento: '2027-07-31' }]),
    );
    expect([otroVencimiento.estado, mensaje(otroVencimiento.cuerpo)]).toEqual([
      400,
      'Línea 1: el lote A de P-00001 ya existe con vencimiento 30/06/2027',
    ]);

    const sinDocumento = await recibir(IDS.ada, {
      ...cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'A' }]),
      factura: '',
    });
    expect(sinDocumento.estado).toBe(400);

    const inexistente = await recibir(IDS.ada, {
      ...cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'A' }]),
      ordenId: randomUUID(),
    });
    expect([inexistente.estado, mensaje(inexistente.cuerpo)]).toEqual([
      404,
      'Esa orden de compra no existe en esta empresa',
    ]);
  });

  it('una orden con recepciones ya no se edita, aunque se anulen', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const recepcion = await recibirOk(IDS.ada, orden, [{ cantidad: '10', lote: 'A' }]);
    expect((await anular(IDS.ada, recepcion)).estado).toBe(200);
    expect((await ordenActual(orden)).estado).toBe('emitida');
    const editar = await pedir(`/ordenes-compra/${orden.id}`, {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: {
        proveedorId: IDS.proveedor,
        almacenId: IDS.almacen,
        moneda: 'PEN',
        tipoCambio: '',
        fechaEntrega: '',
        condicionPago: '',
        notas: '',
        lineas: [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '9', precio: '20' }],
      },
    });
    expect([editar.estado, mensaje(editar.cuerpo)]).toEqual([
      409,
      'Esta orden ya tiene recepciones: no se puede editar',
    ]);
  });
});

describe('Solicitudes repetidas y simultáneas (ejemplo aprobado 3)', () => {
  it('repetir el mismo envío devuelve la misma recepción y no duplica el stock', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const cuerpo = cuerpoRecepcion(orden, [{ cantidad: '4', lote: 'A' }]);
    const primera = await recibir(IDS.ada, cuerpo);
    const segunda = await recibir(IDS.ada, cuerpo);
    expect([primera.estado, segunda.estado]).toEqual([201, 201]);
    expect(recepcionSchema.parse(segunda.cuerpo).id).toBe(recepcionSchema.parse(primera.cuerpo).id);
    expect((await stock(IDS.kilos)).cantidad).toBe('4');

    // Y también si los dos envíos llegan a la vez.
    const otro = cuerpoRecepcion(orden, [{ cantidad: '3', lote: 'A' }]);
    const aLaVez = await Promise.all([recibir(IDS.ada, otro), recibir(IDS.ada, otro)]);
    expect(aLaVez.map((r) => r.estado)).toEqual([201, 201]);
    const ids = aLaVez.map((r) => recepcionSchema.parse(r.cuerpo).id);
    expect(ids[0]).toBe(ids[1]);
    expect((await stock(IDS.kilos)).cantidad).toBe('7');
    expect(await admin.recepcion.count({ where: { ordenId: orden.id } })).toBe(2);
    expect((await ordenActual(orden)).lineas[0]?.cantidadRecibida).toBe('7');
  });

  it('dos personas reciben a la vez lo que falta: solo una lo logra', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const resultados = await Promise.all([
      recibir(IDS.ada, cuerpoRecepcion(orden, [{ cantidad: '6', lote: 'A' }])),
      recibir(IDS.alma, cuerpoRecepcion(orden, [{ cantidad: '6', lote: 'B' }])),
    ]);
    expect(resultados.map((r) => r.estado).sort()).toEqual([201, 400]);
    expect((await stock(IDS.kilos)).cantidad).toBe('6');
    expect((await ordenActual(orden)).lineas[0]?.cantidadRecibida).toBe('6');
  });

  it('dos personas anulan a la vez: solo una lo logra', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const recepcion = await recibirOk(IDS.ada, orden, [{ cantidad: '10', lote: 'A' }]);
    const resultados = await Promise.all([anular(IDS.ada, recepcion), anular(IDS.eva, recepcion)]);
    expect(resultados.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect((await stock(IDS.kilos)).cantidad).toBe('0');
    expect((await kardex(IDS.kilos)).length).toBe(2);
  });
});

describe('Anular', () => {
  it('retira el stock, deshace el promedio y devuelve la orden a emitida', async () => {
    const a = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '25', precio: '22.4' },
    ]);
    await recibirOk(IDS.ada, a, [{ cantidad: '25', lote: 'A' }]);
    const b = await ordenEmitida(
      [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '5', precio: '7' }],
      { moneda: 'USD', tipoCambio: '3.750' },
    );
    const recepcion = await recibirOk(IDS.ada, b, [{ cantidad: '5', lote: 'C' }]);
    expect((await stock(IDS.kilos)).promedio).toBe('23.0417');

    const { estado, cuerpo } = await anular(IDS.eva, recepcion, 'Llegó otro producto');
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(recepcionSchema.parse(cuerpo)).toMatchObject({
      estado: 'anulada',
      anulacion: { por: { id: IDS.eva }, motivo: 'Llegó otro producto' },
    });
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '25',
      promedio: '22.4000',
      lotes: { A: '25', C: '0' },
    });
    expect((await kardex(IDS.kilos)).at(-1)).toEqual({
      tipo: 'anulacion_compra',
      lote: 'C',
      cantidad: '-5',
      costoUnitario: '26.2500',
      costoTotal: '-131.25',
      saldoLote: '0',
      saldoProducto: '25',
      costoPromedio: '22.4000',
    });
    const orden = await ordenActual(b);
    expect([orden.estado, orden.lineas[0]?.cantidadRecibida]).toEqual(['emitida', '0']);

    const otraVez = await anular(IDS.ada, recepcion);
    expect([otraVez.estado, mensaje(otraVez.cuerpo)]).toEqual([
      409,
      'Esta recepción ya está anulada',
    ]);
  });

  it('no deja el stock negativo: si ya salió parte del lote, no se anula', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '15', precio: '24' },
    ]);
    const recepcion = await recibirOk(IDS.ada, orden, [{ cantidad: '15', lote: 'B' }]);
    // Las salidas llegan en la tarea 4d; aquí se simula que salieron 2 kg del lote B.
    await admin.existencia.updateMany({ where: { productoId: IDS.kilos }, data: { cantidad: 13 } });
    await admin.costoProducto.updateMany({
      where: { productoId: IDS.kilos },
      data: { cantidad: 13 },
    });
    const { estado, cuerpo } = await anular(IDS.ada, recepcion);
    expect([estado, mensaje(cuerpo)]).toEqual([
      409,
      'Solo hay 13 kg del lote B de P-00001 en Almacén principal: no se puede anular esta recepción',
    ]);
    expect((await stock(IDS.kilos)).cantidad).toBe('13');
  });
});

describe('Listado y órdenes por recibir', () => {
  it('lista recepciones con filtros y las órdenes que faltan recibir', async () => {
    const a = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const b = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    await ordenEmitida(
      [{ productoId: IDS.kilos, unidad: 'kg', cantidad: '1', precio: '1' }],
      undefined,
      false,
    );
    const ra = await recibirOk(IDS.ada, a, [{ cantidad: '10', lote: 'A' }], {
      factura: 'F001-777',
    });
    await recibirOk(IDS.ada, b, [{ cantidad: '5', lote: 'B' }], { factura: '', guia: 'T001-9' });

    const listar = async (consulta: string) => {
      const { estado, cuerpo } = await pedir(`/recepciones?${consulta}`, { usuario: IDS.ada });
      expect(estado).toBe(200);
      return respuestaRecepcionesSchema.parse(cuerpo);
    };
    expect((await listar('')).total).toBe(2);
    expect((await listar('busqueda=f001-777')).elementos.map((r) => r.id)).toEqual([ra.id]);
    expect((await listar('busqueda=RC-00000001')).elementos.map((r) => r.id)).toEqual([ra.id]);
    expect((await listar(`ordenId=${a.id}`)).elementos.map((r) => r.id)).toEqual([ra.id]);
    expect((await listar('busqueda=t001-9')).elementos[0]?.guia).toBe('T001-9');
    expect((await listar('estado=anulada')).total).toBe(0);
    expect((await pedir('/recepciones?estado=otro', { usuario: IDS.ada })).estado).toBe(400);

    // Por recibir: la emitida con algo pendiente, no la recibida ni el borrador.
    const { cuerpo } = await pedir('/recepciones/ordenes', { usuario: IDS.alma });
    const porRecibir = respuestaOrdenesPorRecibirSchema.parse(cuerpo);
    expect(porRecibir.elementos.map((o) => [o.numero, o.estado])).toEqual([
      [b.numero, 'recibida_parcial'],
    ]);
    const detalle = await pedir(`/recepciones/ordenes/${b.id}`, { usuario: IDS.alma });
    expect(detalle.estado).toBe(200);
    const orden = ordenPorRecibirSchema.parse(detalle.cuerpo);
    expect(orden.lineas[0]).toEqual({
      id: b.lineas[0]?.id,
      codigo: 'P-00001',
      descripcion: 'Base ficticia',
      unidad: 'kg',
      unidadProducto: 'kg',
      cantidad: '10',
      cantidadRecibida: '5',
    });
    // Sin precios para quien recibe.
    expect(JSON.stringify(detalle.cuerpo)).not.toContain('precio');
  });
});

describe('Permisos (tabla aprobada)', () => {
  it('Almacén recibe sin ver costos y no anula', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.gramos, unidad: 'kg', cantidad: '2', precio: '3100' },
    ]);
    const recepcion = await recibirOk(IDS.alma, orden, [{ cantidad: '2', lote: 'G-1' }]);
    expect(recepcion.costoTotal).toBeNull();
    expect(recepcion.lineas[0]).toMatchObject({
      cantidadBase: '2000',
      precio: null,
      costoUnitario: null,
      costoTotal: null,
    });
    const visto = await pedir(`/recepciones/${recepcion.id}`, { usuario: IDS.alma });
    expect(recepcionSchema.parse(visto.cuerpo).costoTotal).toBeNull();
    const lista = await pedir('/recepciones', { usuario: IDS.alma });
    expect(respuestaRecepcionesSchema.parse(lista.cuerpo).elementos[0]?.costoTotal).toBeNull();
    expect(await anular(IDS.alma, recepcion)).toMatchObject(SIN_PERMISO);
    // El Administrador sí ve los costos.
    const deAda = await pedir(`/recepciones/${recepcion.id}`, { usuario: IDS.ada });
    expect(recepcionSchema.parse(deAda.cuerpo).costoTotal).toBe('6200.00');
  });

  it('Vendedor y Solo lectura ven recepciones, pero no reciben', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const recepcion = await recibirOk(IDS.eva, orden, [{ cantidad: '1', lote: 'A' }]);
    for (const quien of [IDS.vito, IDS.lea]) {
      const lista = await pedir('/recepciones', { usuario: quien });
      expect(lista.estado).toBe(200);
      expect(respuestaRecepcionesSchema.parse(lista.cuerpo).elementos[0]?.costoTotal).toBeNull();
      expect((await pedir(`/recepciones/${recepcion.id}`, { usuario: quien })).estado).toBe(200);
      expect(
        await recibir(quien, cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'A' }])),
      ).toMatchObject(SIN_PERMISO);
      expect(await pedir('/recepciones/ordenes', { usuario: quien })).toMatchObject(SIN_PERMISO);
      expect(await anular(quien, recepcion)).toMatchObject(SIN_PERMISO);
    }
  });

  it('deja la recepción y el cambio de la orden en la auditoría', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const recepcion = await recibirOk(IDS.alma, orden, [{ cantidad: '10', lote: 'A' }]);
    await anular(IDS.eva, recepcion, 'Lote equivocado');
    const registros = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaM, entidad: { in: ['recepcion', 'orden_compra'] } },
      orderBy: { fecha: 'asc' },
      select: { entidad: true, accion: true, usuarioId: true, valorNuevo: true },
    });
    expect(registros.filter((r) => r.entidad === 'recepcion')).toMatchObject([
      { accion: 'registrar_recepcion', usuarioId: IDS.alma },
      { accion: 'anular_recepcion', usuarioId: IDS.eva, valorNuevo: { motivo: 'Lote equivocado' } },
    ]);
    expect(
      registros
        .filter((r) => r.accion === 'cambiar_estado_orden_compra')
        .map((r) => (r.valorNuevo as { estado: string }).estado),
    ).toEqual(['Emitida', 'Recibida', 'Emitida']);
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('N no ve, no recibe ni anula recepciones de M', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    const recepcion = await recibirOk(IDS.ada, orden, [{ cantidad: '5', lote: 'A' }]);
    const lista = await pedir('/recepciones', { usuario: IDS.zoe });
    expect(respuestaRecepcionesSchema.parse(lista.cuerpo).total).toBe(0);
    expect((await pedir(`/recepciones/${recepcion.id}`, { usuario: IDS.zoe })).estado).toBe(404);
    expect((await pedir(`/recepciones/ordenes/${orden.id}`, { usuario: IDS.zoe })).estado).toBe(
      404,
    );
    const porRecibir = await pedir('/recepciones/ordenes', { usuario: IDS.zoe });
    expect(respuestaOrdenesPorRecibirSchema.parse(porRecibir.cuerpo).total).toBe(0);
    const ajena = await recibir(IDS.zoe, cuerpoRecepcion(orden, [{ cantidad: '1', lote: 'A' }]));
    expect(ajena.estado).toBe(404);
    expect((await anular(IDS.zoe, recepcion)).estado).toBe(404);
    expect((await stock(IDS.kilos)).cantidad).toBe('5');
  });

  it('en la base (RLS): N no lee ni cambia stock de M, y el kardex no se edita', async () => {
    const orden = await ordenEmitida([
      { productoId: IDS.kilos, unidad: 'kg', cantidad: '10', precio: '20' },
    ]);
    await recibirOk(IDS.ada, orden, [{ cantidad: '5', lote: 'A' }]);
    const bd = new BaseDatosService(urlApiPruebas);
    const enN = { empresaId: IDS.empresaN, usuarioId: IDS.zoe };
    const enM = { empresaId: IDS.empresaM, usuarioId: IDS.ada };
    try {
      const filas = await bd.enEmpresa(enN, (tx) =>
        Promise.all([
          tx.lote.count(),
          tx.existencia.count(),
          tx.costoProducto.count(),
          tx.movimiento.count(),
          tx.recepcion.count(),
          tx.recepcionLinea.count(),
        ]),
      );
      expect(filas).toEqual([0, 0, 0, 0, 0, 0]);
      const cambiadas = await bd.enEmpresa(enN, (tx) =>
        tx.existencia.updateMany({ data: { cantidad: 999 } }),
      );
      expect(cambiadas.count).toBe(0);
      await expect(
        bd.enEmpresa(enM, (tx) => tx.movimiento.updateMany({ data: { cantidad: 1 } })),
      ).rejects.toThrow(/permission denied/);
      await expect(bd.enEmpresa(enM, (tx) => tx.movimiento.deleteMany())).rejects.toThrow(
        /permission denied/,
      );
      await expect(bd.enEmpresa(enM, (tx) => tx.existencia.deleteMany())).rejects.toThrow(
        /permission denied/,
      );
      await expect(
        bd.enEmpresa(enM, (tx) => tx.recepcion.updateMany({ data: { factura: 'X' } })),
      ).rejects.toThrow(/permission denied/);
      // La base tampoco acepta stock negativo.
      await expect(
        bd.enEmpresa(enM, (tx) => tx.existencia.updateMany({ data: { cantidad: -1 } })),
      ).rejects.toThrow(/existencias_cantidad/);
    } finally {
      await bd.onModuleDestroy();
    }
    expect((await stock(IDS.kilos)).cantidad).toBe('5');
  });
});
