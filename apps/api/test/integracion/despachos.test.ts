// Despacho (paso 5b), en dos pasos: preparar (elige lotes; sigue reservado; se corrige o se
// anula) y despachar (sale del stock y va al kardex). Se propone primero el lote que vence
// antes; un lote vencido no sale, aunque venza entre los dos pasos; puede ser parcial (lo que
// falta sigue reservado); dos salidas a la vez no dejan stock negativo (ejemplo 4,
// docs/decisiones/0014). También: permisos, aislamiento y la
// opción de la empresa "vencimiento obligatorio".
import {
  despachoSchema,
  datosEmpresaSchema,
  pedidoSchema,
  preparacionDespachoSchema,
  proformaSchema,
  respuestaKardexSchema,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('701'),
  empresaQ: id('702'),
  ada: id('711'),
  eli: id('712'),
  vito: id('713'),
  alma: id('714'),
  zoe: id('715'),
  principal: id('721'),
  almacenQ: id('722'),
  kilos: id('731'),
  frascos: id('732'),
  productoQ: id('733'),
  cliente: id('741'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

const mensaje = (cuerpo: unknown) => {
  const texto = (cuerpo as { message?: string | string[] }).message;
  return Array.isArray(texto) ? texto.join(' | ') : texto;
};

async function ajuste(tipo: string, lineas: object[], quien: string = IDS.ada) {
  return pedir('/ajustes', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: {
      tipo,
      almacenId: IDS.principal,
      idSolicitud: randomUUID(),
      motivo: 'Prueba de despacho',
      lineas,
    },
  });
}

/** Pedido aprobado (por Eli, Encargado) con esas líneas, en el almacén principal. */
async function aprobado(lineas: { productoId: string; cantidad: string }[]) {
  const creada = await pedir('/proformas', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: {
      clienteId: IDS.cliente,
      moneda: 'PEN',
      diasVigencia: 7,
      condicionPago: 'Contado',
      lineas: lineas.map((l) => ({ precio: '22', ...l })),
    },
  });
  expect(creada.estado, JSON.stringify(creada.cuerpo)).toBe(201);
  const pf = proformaSchema.parse(creada.cuerpo);
  const emitida = await pedir(`/proformas/${pf.id}/emitir`, {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { actualizadoEn: pf.actualizadoEn },
  });
  expect(emitida.estado, JSON.stringify(emitida.cuerpo)).toBe(200);
  const pedido = await pedir('/pedidos', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { proformaId: pf.id, almacenId: IDS.principal, idSolicitud: randomUUID() },
  });
  expect(pedido.estado, JSON.stringify(pedido.cuerpo)).toBe(201);
  const { id: pedidoId } = pedidoSchema.parse(pedido.cuerpo);
  const aprobacion = await pedir(`/pedidos/${pedidoId}/aprobar`, {
    usuario: IDS.eli,
    metodo: 'POST',
  });
  expect(aprobacion.estado, JSON.stringify(aprobacion.cuerpo)).toBe(200);
  return pedidoSchema.parse(aprobacion.cuerpo);
}
async function propuesta(pedidoId: string, quien: string = IDS.alma) {
  const r = await pedir(`/pedidos/${pedidoId}/despacho`, { usuario: quien });
  expect(r.estado, JSON.stringify(r.cuerpo)).toBe(200);
  return preparacionDespachoSchema.parse(r.cuerpo);
}

type Linea = { productoId?: string; loteId: string; cantidad: string };
const conProducto = (lineas: Linea[]) => lineas.map((l) => ({ productoId: IDS.kilos, ...l }));

/** Paso 1: prepara el despacho (no mueve stock). */
const preparar = (
  pedidoId: string,
  lineas: Linea[],
  { quien = IDS.alma, idSolicitud = randomUUID() }: { quien?: string; idSolicitud?: string } = {},
) =>
  pedir('/despachos', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { pedidoId, idSolicitud, lineas: conProducto(lineas) },
  });

async function prepararBien(...args: Parameters<typeof preparar>) {
  const { estado, cuerpo } = await preparar(...args);
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return despachoSchema.parse(cuerpo);
}

/** Paso 2: sale del stock. */
const salir = (despachoId: string, quien: string = IDS.alma) =>
  pedir(`/despachos/${despachoId}/despachar`, { usuario: quien, metodo: 'POST' });

async function salirBien(despachoId: string) {
  const { estado, cuerpo } = await salir(despachoId);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return despachoSchema.parse(cuerpo);
}

/** Los dos pasos seguidos. */
async function despacharBien(pedidoId: string, lineas: Linea[]) {
  return salirBien((await prepararBien(pedidoId, lineas)).id);
}

const corregir = (
  despacho: { id: string; actualizadoEn: string },
  lineas: Linea[],
  quien = IDS.alma,
) =>
  pedir(`/despachos/${despacho.id}`, {
    usuario: quien,
    metodo: 'PUT',
    cuerpo: { actualizadoEn: despacho.actualizadoEn, lineas: conProducto(lineas) },
  });

const anular = (despachoId: string, quien = IDS.alma) =>
  pedir(`/despachos/${despachoId}/anular`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { motivo: 'Se armó con el lote equivocado' },
  });

const movimientosDespacho = () =>
  admin.movimiento.count({ where: { empresaId: IDS.empresaP, tipo: 'despacho_salida' } });

async function pedido(pedidoId: string) {
  const r = await pedir(`/pedidos/${pedidoId}`, { usuario: IDS.ada });
  expect(r.estado).toBe(200);
  return pedidoSchema.parse(r.cuerpo);
}

async function lote(codigo: string, productoId: string = IDS.kilos) {
  const fila = await admin.lote.findFirstOrThrow({
    where: { empresaId: IDS.empresaP, productoId, codigo },
    select: { id: true },
  });
  return fila.id;
}

async function stockLote(codigo: string) {
  const fila = await admin.existencia.findFirst({
    where: { empresaId: IDS.empresaP, lote: { codigo, productoId: IDS.kilos } },
    select: { cantidad: true },
  });
  return fila?.cantidad.toFixed() ?? '0';
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999998011',
    razonSocial: 'Empresa Prueba Despachos P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999998012',
    razonSocial: 'Empresa Prueba Despachos Q S.A.C.',
  });
  const personas = [
    [IDS.ada, 'ada', IDS.empresaP, rolesP.administrador],
    [IDS.eli, 'eli', IDS.empresaP, rolesP.encargado],
    [IDS.vito, 'vito', IDS.empresaP, rolesP.vendedor],
    [IDS.alma, 'alma', IDS.empresaP, rolesP.almacen],
    [IDS.zoe, 'zoe', IDS.empresaQ, rolesQ.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([usuarioId, nombre]) => ({
      id: usuarioId,
      correo: `${nombre}.despachos@ejemplo.test`,
      nombre: `${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.principal, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
      { id: IDS.almacenQ, empresaId: IDS.empresaQ, nombre: 'Almacén principal' },
    ],
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.kilos,
        empresaId: IDS.empresaP,
        codigo: 'P-00001',
        nombre: 'Base ficticia',
        unidadBase: 'kg',
      },
      {
        id: IDS.frascos,
        empresaId: IDS.empresaP,
        codigo: 'P-00002',
        nombre: 'Frasco ficticio',
        unidadBase: 'unidad',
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
  await admin.cliente.create({
    data: {
      id: IDS.cliente,
      empresaId: IDS.empresaP,
      tipoDocumento: 'ruc',
      numeroDocumento: '20999998021',
      nombre: 'Cliente Ficticio Despachos S.A.C.',
    },
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Ejemplo 4: L1 (10 kg, vence 31/03/2099) ingresó antes que L2 (15 kg, vence 31/01/2099);
  // L0 (5 kg) venció el 30/11/2020. Además 100 frascos. Sin pedidos ni despachos.
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.despachoLinea.deleteMany({ where: { empresaId } });
  await admin.despacho.deleteMany({ where: { empresaId } });
  await admin.pedidoLinea.deleteMany({ where: { empresaId } });
  await admin.pedido.deleteMany({ where: { empresaId } });
  await admin.proformaLinea.deleteMany({ where: { empresaId } });
  await admin.proforma.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.ajusteLinea.deleteMany({ where: { empresaId } });
  await admin.ajuste.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
  await admin.empresa.update({
    where: { id: IDS.empresaP },
    data: { vencimientoObligatorio: false },
  });
  for (const lineas of [
    [
      {
        productoId: IDS.kilos,
        cantidad: '5',
        lote: 'L0',
        vencimiento: '2020-11-30',
        costoUnitario: '18',
      },
      {
        productoId: IDS.kilos,
        cantidad: '10',
        lote: 'L1',
        vencimiento: '2099-03-31',
        costoUnitario: '20',
      },
    ],
    [
      {
        productoId: IDS.kilos,
        cantidad: '15',
        lote: 'L2',
        vencimiento: '2099-01-31',
        costoUnitario: '24',
      },
      { productoId: IDS.frascos, cantidad: '100', lote: 'F', costoUnitario: '1.5' },
    ],
  ]) {
    const r = await ajuste('inventario_inicial', lineas);
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  }
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

async function aprobadoPorAprobar(cantidad: string) {
  const creada = await pedir('/proformas', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: {
      clienteId: IDS.cliente,
      moneda: 'PEN',
      diasVigencia: 7,
      condicionPago: 'Contado',
      lineas: [{ productoId: IDS.kilos, cantidad, precio: '22' }],
    },
  });
  const pf = proformaSchema.parse(creada.cuerpo);
  const emitida = await pedir(`/proformas/${pf.id}/emitir`, {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { actualizadoEn: pf.actualizadoEn },
  });
  expect(emitida.estado).toBe(200);
  const r = await pedir('/pedidos', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { proformaId: pf.id, almacenId: IDS.principal, idSolicitud: randomUUID() },
  });
  return pedidoSchema.parse(r.cuerpo);
}

describe('Ejemplo 4: despacho por lotes, parcial y en el kardex', () => {
  it('propone primero el lote que vence antes, sin el vencido', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const preparacion = await propuesta(p.id);
    expect(preparacion.despacho).toBeNull();
    const [kilos] = preparacion.productos;
    expect(kilos).toMatchObject({ pedido: '20', despachado: '0', pendiente: '20', faltante: '0' });
    expect(kilos?.lotes.map((l) => [l.lote, l.cantidad, l.vencido])).toEqual([
      ['L0', '5', true],
      ['L2', '15', false],
      ['L1', '10', false],
    ]);
    expect(kilos?.propuesta).toEqual([
      { loteId: await lote('L2'), cantidad: '15' },
      { loteId: await lote('L1'), cantidad: '5' },
    ]);
  });

  it('un despacho parcial deja reservado lo que falta; el segundo lo completa', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);

    // Salen 12 kg de L2: faltan 8, que siguen reservados.
    const primero = await despacharBien(p.id, [{ loteId: await lote('L2'), cantidad: '12' }]);
    expect(primero).toMatchObject({ numero: 'DE-00000001', estado: 'despachado' });
    expect(primero.salida?.por.nombre).toBe('Alma Prueba');
    expect(primero.lineas).toEqual([
      expect.objectContaining({ lote: 'L2', vencimiento: '2099-01-31', cantidad: '12' }),
    ]);
    let actual = await pedido(p.id);
    expect(actual.estado).toBe('aprobado');
    expect(actual.lineas[0]).toMatchObject({ despachado: '12', preparado: '0', pendiente: '8' });
    expect(actual.despachos.map((d) => [d.numero, d.estado])).toEqual([
      ['DE-00000001', 'despachado'],
    ]);
    expect(await stockLote('L2')).toBe('3');

    // Vigente 13 kg (L1 10 + L2 3), reservado 8: para otro pedido quedan 5.
    expect((await pedido((await aprobadoPorAprobar('6')).id)).lineas[0]?.disponible).toBe('5');

    // La propuesta para lo que falta: L2 3 y L1 5.
    const [kilos] = (await propuesta(p.id)).productos;
    expect(kilos).toMatchObject({ pedido: '20', despachado: '12', pendiente: '8' });
    expect(kilos?.propuesta).toEqual([
      { loteId: await lote('L2'), cantidad: '3' },
      { loteId: await lote('L1'), cantidad: '5' },
    ]);
    const segundo = await despacharBien(p.id, kilos?.propuesta ?? []);
    expect(segundo.numero).toBe('DE-00000002');
    actual = await pedido(p.id);
    expect(actual.estado).toBe('despachado');
    expect(actual.lineas[0]).toMatchObject({ despachado: '20', pendiente: '0' });

    // Ya no reserva nada: quedan 5 kg vigentes, todos libres.
    expect((await pedido((await aprobadoPorAprobar('5')).id)).lineas[0]?.disponible).toBe('5');
    const otraVez = await pedir(`/pedidos/${p.id}/despacho`, { usuario: IDS.alma });
    expect(otraVez.estado).toBe(409);
    expect(mensaje(otraVez.cuerpo)).toBe(`El pedido ${p.numero} ya se despachó completo`);
  });

  it('cada salida aparece en el kardex con su despacho, al costo promedio', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    await despacharBien(p.id, [{ loteId: await lote('L2'), cantidad: '12' }]);
    await despacharBien(p.id, [
      { loteId: await lote('L2'), cantidad: '3' },
      { loteId: await lote('L1'), cantidad: '5' },
    ]);
    const r = await pedir(`/inventario/kardex?productoId=${IDS.kilos}&tipo=despacho_salida`, {
      usuario: IDS.ada,
    });
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(200);
    const kardex = respuestaKardexSchema.parse(r.cuerpo);
    expect(
      kardex.elementos.map((m) => [m.documento.numero, m.lote.codigo, m.cantidad, m.saldoLote]),
    ).toEqual([
      ['DE-00000002', 'L1', '-5', '5'],
      ['DE-00000002', 'L2', '-3', '0'],
      ['DE-00000001', 'L2', '-12', '3'],
    ]);
    // Promedio de 5×18 + 10×20 + 15×24 = 650 / 30 kg.
    expect(kardex.elementos.every((m) => m.costoUnitario === '21.6667')).toBe(true);
    expect(kardex.elementos.every((m) => m.documento.tipo === 'despacho')).toBe(true);
    const acciones = await admin.auditoria.findMany({
      where: {
        empresaId: IDS.empresaP,
        accion: { in: ['preparar_despacho', 'registrar_despacho'] },
      },
      select: { accion: true },
    });
    expect(acciones.filter((a) => a.accion === 'preparar_despacho')).toHaveLength(2);
    expect(acciones.filter((a) => a.accion === 'registrar_despacho')).toHaveLength(2);
  });

  it('un lote vencido no se prepara', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '3' }]);
    const r = await preparar(p.id, [{ loteId: await lote('L0'), cantidad: '3' }]);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      'El lote L0 de P-00001 venció el 30/11/2020: un lote vencido no sale por despacho, solo por ajuste',
    );
    expect(await stockLote('L0')).toBe('5');
    expect(await admin.despacho.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
  });
});

describe('Dos pasos: preparado y despachado', () => {
  it('preparado: elige lotes, sigue reservado y no sale del stock ni va al kardex', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const preparado = await prepararBien(p.id, [
      { loteId: await lote('L2'), cantidad: '15' },
      { loteId: await lote('L1'), cantidad: '5' },
    ]);
    expect(preparado).toMatchObject({ numero: 'DE-00000001', estado: 'preparado', salida: null });
    expect(await stockLote('L2')).toBe('15');
    expect(await stockLote('L1')).toBe('10');
    expect(await movimientosDespacho()).toBe(0);

    // El pedido sigue aprobado y con todo reservado: a otro pedido le quedan 25 − 20 = 5.
    const actual = await pedido(p.id);
    expect(actual.estado).toBe('aprobado');
    expect(actual.lineas[0]).toMatchObject({ preparado: '20', despachado: '0', pendiente: '20' });
    expect((await pedido((await aprobadoPorAprobar('6')).id)).lineas[0]?.disponible).toBe('5');

    // Ya no queda nada por preparar.
    const [kilos] = (await propuesta(p.id)).productos;
    expect(kilos).toMatchObject({ despachado: '20', pendiente: '0' });
    const otro = await preparar(p.id, [{ loteId: await lote('L1'), cantidad: '1' }]);
    expect(otro.estado).toBe(409);
    expect(mensaje(otro.cuerpo)).toBe('De P-00001 faltan preparar 0 kg: no pueden salir 1 kg');

    // Al despachar sale del stock y el pedido queda despachado.
    const hecho = await salirBien(preparado.id);
    expect(hecho.estado).toBe('despachado');
    expect(await stockLote('L2')).toBe('0');
    expect(await movimientosDespacho()).toBe(2);
    expect((await pedido(p.id)).estado).toBe('despachado');
  });

  it('un preparado se corrige: cambia lotes y cantidades, sin pisar a otra persona', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '12' }]);
    const r = await corregir(preparado, [
      { loteId: await lote('L1'), cantidad: '10' },
      { loteId: await lote('L2'), cantidad: '10' },
    ]);
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(200);
    const corregido = despachoSchema.parse(r.cuerpo);
    expect(corregido.lineas.map((l) => [l.lote, l.cantidad])).toEqual([
      ['L1', '10'],
      ['L2', '10'],
    ]);
    // Con la versión vieja, no se pisa.
    const vieja = await corregir(preparado, [{ loteId: await lote('L2'), cantidad: '1' }]);
    expect(vieja.estado).toBe(409);
    expect(mensaje(vieja.cuerpo)).toBe(
      'Otra persona cambió el despacho DE-00000001: vuelve a abrirlo',
    );
    // Para corregir, la propuesta son sus líneas y cuenta lo suyo como libre.
    const edicion = await pedir(`/despachos/${preparado.id}/preparacion`, { usuario: IDS.alma });
    const datos = preparacionDespachoSchema.parse(edicion.cuerpo);
    expect(datos.despacho?.numero).toBe('DE-00000001');
    expect(datos.productos[0]).toMatchObject({ pendiente: '20' });
    expect(datos.productos[0]?.propuesta).toHaveLength(2);
    expect(await movimientosDespacho()).toBe(0);

    // Ya despachado, no se corrige ni se anula.
    await salirBien(corregido.id);
    const tarde = await corregir(corregido, [{ loteId: await lote('L2'), cantidad: '1' }]);
    expect(tarde.estado).toBe(409);
    expect(mensaje(tarde.cuerpo)).toBe('El despacho DE-00000001 ya salió del almacén');
    expect((await anular(corregido.id)).estado).toBe(409);
    expect(
      await admin.auditoria.count({
        where: { empresaId: IDS.empresaP, accion: 'corregir_despacho' },
      }),
    ).toBe(1);
  });

  it('un preparado se anula con motivo; lo del pedido sigue reservado', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '15' }]);
    const r = await anular(preparado.id);
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(200);
    const anulado = despachoSchema.parse(r.cuerpo);
    expect(anulado.estado).toBe('anulado');
    expect(anulado.anulacion?.motivo).toBe('Se armó con el lote equivocado');
    expect((await salir(anulado.id)).estado).toBe(409);
    const actual = await pedido(p.id);
    expect(actual.lineas[0]).toMatchObject({ preparado: '0', pendiente: '20' });
    expect((await pedido((await aprobadoPorAprobar('6')).id)).lineas[0]?.disponible).toBe('5');
    // Se puede preparar de nuevo.
    await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '15' }]);
  });

  it('si un lote vence entre preparar y despachar, no sale', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '12' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '12' }]);
    // Pasa el tiempo: L2 vence (se adelanta su fecha, como si hubiera llegado el día).
    await admin.lote.update({
      where: { id: await lote('L2') },
      data: { vencimiento: new Date('2020-12-31T00:00:00Z') },
    });
    const r = await salir(preparado.id);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      'El lote L2 de P-00001 venció el 31/12/2020: no sale por despacho. Corrige el despacho DE-00000001 y elige otro lote',
    );
    expect(await stockLote('L2')).toBe('15');
    expect(await movimientosDespacho()).toBe(0);
    const sigue = await pedir(`/despachos/${preparado.id}`, { usuario: IDS.alma });
    expect(despachoSchema.parse(sigue.cuerpo).estado).toBe('preparado');

    // Corregido con L1, sale.
    const corregido = await corregir(preparado, [{ loteId: await lote('L1'), cantidad: '10' }]);
    expect(corregido.estado, JSON.stringify(corregido.cuerpo)).toBe(200);
    await salirBien(preparado.id);
    expect(await stockLote('L1')).toBe('0');
  });

  it('al preparar, el lote debe tener ese stock', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const r = await preparar(p.id, [{ loteId: await lote('L2'), cantidad: '16' }]);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      'El lote L2 de P-00001 tiene 15 kg en Almacén principal: no pueden salir 16',
    );
  });
});

describe('Despachos simultáneos', () => {
  it('dos salidas a la vez del mismo lote no dejan stock negativo', async () => {
    // A y B reservan 10 kg cada uno (25 vigentes). Los dos prepararon 10 kg de L2 (15).
    const a = await aprobado([{ productoId: IDS.kilos, cantidad: '10' }]);
    const b = await aprobado([{ productoId: IDS.kilos, cantidad: '10' }]);
    const l2 = await lote('L2');
    const [da, db] = [
      await prepararBien(a.id, [{ loteId: l2, cantidad: '10' }]),
      await prepararBien(b.id, [{ loteId: l2, cantidad: '10' }]),
    ];
    const respuestas = await Promise.all([salir(da.id), salir(db.id)]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect(mensaje(respuestas.find((r) => r.estado === 409)?.cuerpo)).toBe(
      'El lote L2 de P-00001 tiene 5 kg en Almacén principal: no pueden salir 10',
    );
    expect(await stockLote('L2')).toBe('5');
    expect(
      await admin.existencia.count({ where: { empresaId: IDS.empresaP, cantidad: { lt: 0 } } }),
    ).toBe(0);
    const costo = await admin.costoProducto.findUniqueOrThrow({
      where: { empresaId_productoId: { empresaId: IDS.empresaP, productoId: IDS.kilos } },
    });
    expect(costo.cantidad.toFixed()).toBe('20');
    // El rechazado sigue preparado: se puede corregir con otro lote.
    const rechazado = respuestas[0].estado === 409 ? da : db;
    const sigue = await pedir(`/despachos/${rechazado.id}`, { usuario: IDS.alma });
    expect(despachoSchema.parse(sigue.cuerpo).estado).toBe('preparado');
  });

  it('dos preparaciones a la vez del mismo pedido no pasan de lo pedido', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const [l1, l2] = [await lote('L1'), await lote('L2')];
    const respuestas = await Promise.all([
      preparar(p.id, [{ loteId: l2, cantidad: '12' }]),
      preparar(p.id, [{ loteId: l1, cantidad: '10' }]),
    ]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect(mensaje(respuestas.find((r) => r.estado === 409)?.cuerpo)).toMatch(
      /^De P-00001 faltan preparar (8|10) kg: no pueden salir (10|12) kg$/,
    );
  });

  it('despachar dos veces a la vez el mismo despacho saca el stock una sola vez', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '4' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '4' }]);
    const respuestas = await Promise.all([salir(preparado.id), salir(preparado.id)]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect(await movimientosDespacho()).toBe(1);
    expect(await stockLote('L2')).toBe('11');
  });

  it('repetir la misma solicitud de preparar no duplica el despacho', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '4' }]);
    const idSolicitud = randomUUID();
    const l2 = await lote('L2');
    const [uno, dos] = await Promise.all([
      preparar(p.id, [{ loteId: l2, cantidad: '4' }], { idSolicitud }),
      preparar(p.id, [{ loteId: l2, cantidad: '4' }], { idSolicitud }),
    ]);
    expect([uno.estado, dos.estado]).toEqual([201, 201]);
    expect(despachoSchema.parse(uno.cuerpo).id).toBe(despachoSchema.parse(dos.cuerpo).id);
    expect(await admin.despacho.count({ where: { empresaId: IDS.empresaP } })).toBe(1);
  });
});

describe('Reglas del despacho', () => {
  it('no prepara más de lo que falta, ni otro producto, ni un lote de otro producto', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '6' }]);
    let r = await preparar(p.id, [{ loteId: await lote('L2'), cantidad: '7' }]);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe('De P-00001 faltan preparar 6 kg: no pueden salir 7 kg');

    r = await preparar(p.id, [
      { productoId: IDS.frascos, loteId: await lote('F', IDS.frascos), cantidad: '1' },
    ]);
    expect(r.estado).toBe(400);
    expect(mensaje(r.cuerpo)).toBe('Línea 1: ese producto no está en el pedido');

    r = await preparar(p.id, [{ loteId: await lote('F', IDS.frascos), cantidad: '1' }]);
    expect(r.estado).toBe(400);
    expect(mensaje(r.cuerpo)).toBe('Línea 1: ese lote no es de P-00001');

    r = await preparar(p.id, [
      { loteId: await lote('L2'), cantidad: '1' },
      { loteId: await lote('L2'), cantidad: '1' },
    ]);
    expect(r.estado).toBe(400);
    expect(mensaje(r.cuerpo)).toBe('Línea 2: el lote L2 de P-00001 está repetido');
  });

  it('solo despacha pedidos aprobados; un pedido con despachos no se anula', async () => {
    const porAprobar = await aprobadoPorAprobar('2');
    let r = await preparar(porAprobar.id, [{ loteId: await lote('L2'), cantidad: '1' }]);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      `El pedido ${porAprobar.numero} no está aprobado: apruébalo para despacharlo`,
    );

    const anularPedido = (id: string) =>
      pedir(`/pedidos/${id}/anular`, {
        usuario: IDS.ada,
        metodo: 'POST',
        cuerpo: { motivo: 'El cliente desistió' },
      });
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '6' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '1' }]);
    r = await anularPedido(p.id);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      `El pedido ${p.numero} tiene despachos preparados: anúlalos antes de anular el pedido`,
    );
    await salirBien(preparado.id);
    r = await anularPedido(p.id);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      `El pedido ${p.numero} ya tiene despachos que salieron: no se puede anular`,
    );
  });

  it('no toma lo reservado por otro pedido aunque el lote tenga stock', async () => {
    // A reserva 20 de 25. Una merma de 10 en L1 (la merma sí puede tocar lo reservado) deja
    // 15 vigentes. B (5 kg) se aprobó antes: para B no queda nada libre; A puede sacar 10
    // (15 menos los 5 de B).
    const a = await aprobado([{ productoId: IDS.kilos, cantidad: '20' }]);
    const b = await aprobado([{ productoId: IDS.kilos, cantidad: '5' }]);
    const deB = await prepararBien(b.id, [{ loteId: await lote('L2'), cantidad: '5' }]);
    const merma = await ajuste('merma', [{ productoId: IDS.kilos, cantidad: '10', lote: 'L1' }]);
    expect(merma.estado, JSON.stringify(merma.cuerpo)).toBe(201);
    const r = await salir(deB.id);
    expect(r.estado).toBe(409);
    expect(mensaje(r.cuerpo)).toBe(
      'De P-00001 solo hay 0 kg para este pedido en Almacén principal: el resto está vencido o reservado para otros pedidos',
    );
    await despacharBien(a.id, [{ loteId: await lote('L2'), cantidad: '10' }]);
  });
});

describe('Permisos y aislamiento', () => {
  it('Almacén prepara y despacha; el Vendedor solo ve', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '2' }]);
    let r = await pedir(`/pedidos/${p.id}/despacho`, { usuario: IDS.vito });
    expect(r.estado).toBe(403);
    r = await preparar(p.id, [{ loteId: await lote('L2'), cantidad: '2' }], { quien: IDS.vito });
    expect(r.estado).toBe(403);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '2' }]);
    expect((await salir(preparado.id, IDS.vito)).estado).toBe(403);
    expect((await anular(preparado.id, IDS.vito)).estado).toBe(403);
    expect((await corregir(preparado, [], IDS.vito)).estado).toBe(403);
    const hecho = await salirBien(preparado.id);
    expect(hecho.creadoPor.nombre).toBe('Alma Prueba');
    r = await pedir(`/despachos/${hecho.id}`, { usuario: IDS.vito });
    expect(r.estado).toBe(200);
    expect(despachoSchema.parse(r.cuerpo).pedido.numero).toBe(p.numero);
  });

  it('otra empresa no ve ni toca los pedidos, lotes ni despachos de esta', async () => {
    const p = await aprobado([{ productoId: IDS.kilos, cantidad: '2' }]);
    const preparado = await prepararBien(p.id, [{ loteId: await lote('L2'), cantidad: '1' }]);
    let r = await pedir(`/pedidos/${p.id}/despacho`, { usuario: IDS.zoe });
    expect(r.estado).toBe(404);
    r = await pedir(`/despachos/${preparado.id}`, { usuario: IDS.zoe });
    expect(r.estado).toBe(404);
    r = await preparar(p.id, [{ loteId: await lote('L2'), cantidad: '1' }], { quien: IDS.zoe });
    expect(r.estado).toBe(404);
    expect((await salir(preparado.id, IDS.zoe)).estado).toBe(404);
    expect((await anular(preparado.id, IDS.zoe)).estado).toBe(404);
    r = await corregir(preparado, [{ loteId: await lote('L2'), cantidad: '1' }], IDS.zoe);
    expect(r.estado).toBe(404);
    expect(await stockLote('L2')).toBe('15');
    const sigue = await pedir(`/despachos/${preparado.id}`, { usuario: IDS.alma });
    expect(despachoSchema.parse(sigue.cuerpo).estado).toBe('preparado');
  });
});

describe('Opción de la empresa: vencimiento obligatorio', () => {
  it('con la opción, un ingreso sin vencimiento no entra', async () => {
    let r = await pedir('/empresa/inventario', {
      usuario: IDS.vito,
      metodo: 'PUT',
      cuerpo: { vencimientoObligatorio: true },
    });
    expect(r.estado).toBe(403);
    r = await pedir('/empresa/inventario', {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { vencimientoObligatorio: true },
    });
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(200);
    expect(datosEmpresaSchema.parse(r.cuerpo).vencimientoObligatorio).toBe(true);

    r = await ajuste('entrada', [
      { productoId: IDS.kilos, cantidad: '1', lote: 'SIN-FECHA', costoUnitario: '20' },
    ]);
    expect(r.estado).toBe(400);
    expect(mensaje(r.cuerpo)).toBe(
      'Falta el vencimiento del lote SIN-FECHA: la empresa lo pide en todo ingreso de stock',
    );
    r = await ajuste('entrada', [
      {
        productoId: IDS.kilos,
        cantidad: '1',
        lote: 'CON-FECHA',
        vencimiento: '2099-05-31',
        costoUnitario: '20',
      },
    ]);
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
    const auditoria = await admin.auditoria.findFirstOrThrow({
      where: { empresaId: IDS.empresaP, accion: 'configurar_inventario' },
    });
    expect(auditoria.valorNuevo).toEqual({ vencimiento: 'Obligatorio' });
  });

  it('sin la opción (por defecto), el vencimiento es opcional; Q no se ve afectada', async () => {
    await admin.empresa.update({
      where: { id: IDS.empresaP },
      data: { vencimientoObligatorio: true },
    });
    const q = await pedir('/empresa', { usuario: IDS.zoe });
    expect(datosEmpresaSchema.parse(q.cuerpo).vencimientoObligatorio).toBe(false);
    await admin.empresa.update({
      where: { id: IDS.empresaP },
      data: { vencimientoObligatorio: false },
    });
    const r = await ajuste('entrada', [
      { productoId: IDS.kilos, cantidad: '1', lote: 'SIN-FECHA', costoUnitario: '20' },
    ]);
    expect(r.estado, JSON.stringify(r.cuerpo)).toBe(201);
  });
});
