// Pedidos (paso 5, tarea 5a): se crean desde una proforma emitida; al aprobarse reservan su
// stock en el almacén y al anularse lo liberan (ejemplo aprobado 3). La reserva también se
// respeta en las salidas por ajuste y en las transferencias. Aislamiento (ejemplo 6).
import { pedidoSchema, proformaSchema, respuestaPedidosSchema } from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('501'),
  empresaQ: id('502'),
  ada: id('511'),
  eli: id('512'),
  vito: id('513'),
  vale: id('514'),
  alma: id('515'),
  zoe: id('516'),
  principal: id('521'),
  tienda: id('522'),
  apagado: id('523'),
  almacenQ: id('524'),
  kilos: id('531'),
  frascos: id('532'),
  productoQ: id('533'),
  cliente: id('541'),
  clienteQ: id('542'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

const mensaje = (cuerpo: unknown) => {
  const texto = (cuerpo as { message?: string | string[] }).message;
  return Array.isArray(texto) ? texto.join(' | ') : texto;
};

async function proforma(
  quien: string,
  lineas: { productoId: string; cantidad: string; precio?: string }[],
  { emitir = true, clienteId = IDS.cliente }: { emitir?: boolean; clienteId?: string } = {},
) {
  const creada = await pedir('/proformas', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: {
      clienteId,
      moneda: 'PEN',
      diasVigencia: 7,
      condicionPago: 'Contado',
      lineas: lineas.map((l) => ({ precio: '22', ...l })),
    },
  });
  expect(creada.estado, JSON.stringify(creada.cuerpo)).toBe(201);
  const datos = proformaSchema.parse(creada.cuerpo);
  if (!emitir) return datos;
  const emitida = await pedir(`/proformas/${datos.id}/emitir`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { actualizadoEn: datos.actualizadoEn },
  });
  expect(emitida.estado, JSON.stringify(emitida.cuerpo)).toBe(200);
  return proformaSchema.parse(emitida.cuerpo);
}

const crear = (quien: string, cuerpo: Record<string, unknown>) =>
  pedir('/pedidos', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { almacenId: IDS.principal, idSolicitud: randomUUID(), ...cuerpo },
  });

async function crearBien(quien: string, proformaId: string, extra: Record<string, unknown> = {}) {
  const { estado, cuerpo } = await crear(quien, { proformaId, ...extra });
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return pedidoSchema.parse(cuerpo);
}

const accion = (quien: string, pedidoId: string, nombre: 'aprobar' | 'anular', cuerpo = {}) =>
  pedir(`/pedidos/${pedidoId}/${nombre}`, { usuario: quien, metodo: 'POST', cuerpo });

async function accionBien(quien: string, pedidoId: string, nombre: 'aprobar' | 'anular') {
  const { estado, cuerpo } = await accion(
    quien,
    pedidoId,
    nombre,
    nombre === 'anular' ? { motivo: 'El cliente desistió' } : {},
  );
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return pedidoSchema.parse(cuerpo);
}

/** Pedido aprobado de `cantidad` kg en el almacén principal. */
async function aprobado(cantidad: string) {
  const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad }]);
  const pedido = await crearBien(IDS.ada, pf.id);
  return accionBien(IDS.eli, pedido.id, 'aprobar');
}

async function ajuste(tipo: string, lineas: object[], almacenId: string = IDS.principal) {
  return pedir('/ajustes', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: { tipo, almacenId, idSolicitud: randomUUID(), motivo: 'Prueba de reserva', lineas },
  });
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999995011',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999995012',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  const personas = [
    [IDS.ada, 'ada', IDS.empresaP, rolesP.administrador],
    [IDS.eli, 'eli', IDS.empresaP, rolesP.encargado],
    [IDS.vito, 'vito', IDS.empresaP, rolesP.vendedor],
    [IDS.vale, 'vale', IDS.empresaP, rolesP.vendedor],
    [IDS.alma, 'alma', IDS.empresaP, rolesP.almacen],
    [IDS.zoe, 'zoe', IDS.empresaQ, rolesQ.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([usuarioId, nombre]) => ({
      id: usuarioId,
      correo: `${nombre}.pedidos@ejemplo.test`,
      nombre: `${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.principal, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
      { id: IDS.tienda, empresaId: IDS.empresaP, nombre: 'Tienda' },
      { id: IDS.apagado, empresaId: IDS.empresaP, nombre: 'Depósito viejo', activo: false },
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
  await admin.cliente.createMany({
    data: [
      {
        id: IDS.cliente,
        empresaId: IDS.empresaP,
        tipoDocumento: 'ruc',
        numeroDocumento: '20999995021',
        nombre: 'Cliente Ficticio Pedidos S.A.C.',
        direccion: 'Av. Ficticia 456, Lima',
      },
      {
        id: IDS.clienteQ,
        empresaId: IDS.empresaQ,
        tipoDocumento: 'dni',
        numeroDocumento: '99999501',
        nombre: 'Cliente de Q',
      },
    ],
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza con 25 kg vigentes (lote A 10 y B 15) y 5 kg vencidos (lote V) en el
  // principal, 100 frascos, y sin pedidos ni proformas.
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.pedidoLinea.deleteMany({ where: { empresaId } });
  await admin.pedido.deleteMany({ where: { empresaId } });
  await admin.proformaLinea.deleteMany({ where: { empresaId } });
  await admin.proforma.deleteMany({ where: { empresaId } });
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.ajusteLinea.deleteMany({ where: { empresaId } });
  await admin.ajuste.deleteMany({ where: { empresaId } });
  await admin.transferenciaLinea.deleteMany({ where: { empresaId } });
  await admin.transferencia.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
  const inicial = await ajuste('inventario_inicial', [
    { productoId: IDS.kilos, cantidad: '10', lote: 'A', costoUnitario: '20' },
    { productoId: IDS.kilos, cantidad: '15', lote: 'B', costoUnitario: '24' },
    {
      productoId: IDS.kilos,
      cantidad: '5',
      lote: 'V',
      vencimiento: '2020-01-31',
      costoUnitario: '20',
    },
    { productoId: IDS.frascos, cantidad: '100', lote: 'F', costoUnitario: '1.5' },
  ]);
  expect(inicial.estado, JSON.stringify(inicial.cuerpo)).toBe(201);
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Crear un pedido desde una proforma', () => {
  it('copia la proforma, queda por aprobar y la proforma pasa a aceptada', async () => {
    const pf = await proforma(IDS.vito, [
      { productoId: IDS.kilos, cantidad: '10', precio: '22' },
      { productoId: IDS.frascos, cantidad: '3', precio: '15.50' },
    ]);
    const pedido = await crearBien(IDS.vito, pf.id, { nota: 'Entregar el lunes' });
    expect(pedido).toMatchObject({
      numero: 'PE-00000001',
      estado: 'por_aprobar',
      proforma: { id: pf.id, numero: pf.numero },
      cliente: {
        id: IDS.cliente,
        tipoDocumento: 'ruc',
        numeroDocumento: '20999995021',
        nombre: 'Cliente Ficticio Pedidos S.A.C.',
        direccion: 'Av. Ficticia 456, Lima',
      },
      vendedor: { id: IDS.vito, nombre: 'Vito Prueba' },
      almacen: { id: IDS.principal, nombre: 'Almacén principal' },
      moneda: 'PEN',
      tasaIgv: '18',
      // 10 × 22 + 3 × 15.50 = 266.50; IGV 47.97; total 314.47 (ejemplo aprobado 1 del paso 5).
      gravado: '266.50',
      igv: '47.97',
      total: '314.47',
      nota: 'Entregar el lunes',
      creadoPor: { id: IDS.vito },
      aprobacion: null,
      anulacion: null,
    });
    // Disponible para reservar: 25 kg vigentes (el lote V vencido no cuenta) y 100 frascos.
    expect(pedido.lineas.map((l) => [l.codigo, l.cantidad, l.importe])).toEqual([
      ['P-00001', '10', '220.00'],
      ['P-00002', '3', '46.50'],
    ]);
    const detalle = pedidoSchema.parse(
      (await pedir(`/pedidos/${pedido.id}`, { usuario: IDS.vito })).cuerpo,
    );
    expect(detalle.lineas.map((l) => l.disponible)).toEqual(['25', '100']);
    const proformaDespues = await admin.proforma.findUniqueOrThrow({ where: { id: pf.id } });
    expect(proformaDespues.estado).toBe('aceptada');
  });

  it('repetir la solicitud no duplica el pedido', async () => {
    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    const idSolicitud = randomUUID();
    const [uno, dos] = await Promise.all([
      crear(IDS.ada, { proformaId: pf.id, idSolicitud }),
      crear(IDS.ada, { proformaId: pf.id, idSolicitud }),
    ]);
    expect([uno.estado, dos.estado]).toEqual([201, 201]);
    expect(pedidoSchema.parse(uno.cuerpo).id).toBe(pedidoSchema.parse(dos.cuerpo).id);
    expect(await admin.pedido.count({ where: { empresaId: IDS.empresaP } })).toBe(1);
  });

  it('pide una proforma emitida, vigente, sin otro pedido y de un almacén activo', async () => {
    const borrador = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }], {
      emitir: false,
    });
    let respuesta = await crear(IDS.ada, { proformaId: borrador.id });
    expect(respuesta.estado).toBe(409);
    expect(mensaje(respuesta.cuerpo)).toBe(
      `La proforma ${borrador.numero} está en borrador: emítela primero`,
    );

    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    respuesta = await crear(IDS.ada, { proformaId: pf.id, almacenId: IDS.apagado });
    expect(respuesta.estado).toBe(400);
    expect(mensaje(respuesta.cuerpo)).toBe('El almacén Depósito viejo está desactivado');
    respuesta = await crear(IDS.ada, { proformaId: pf.id, almacenId: IDS.almacenQ });
    expect(respuesta.estado).toBe(404);

    const pedido = await crearBien(IDS.ada, pf.id);
    respuesta = await crear(IDS.ada, { proformaId: pf.id });
    expect(respuesta.estado).toBe(409);
    expect(mensaje(respuesta.cuerpo)).toBe(
      `La proforma ${pf.numero} ya tiene el pedido ${pedido.numero}`,
    );

    // Anulado el pedido, la proforma vuelve a emitida y puede tener otro.
    await accionBien(IDS.ada, pedido.id, 'anular');
    expect((await admin.proforma.findUniqueOrThrow({ where: { id: pf.id } })).estado).toBe(
      'emitida',
    );
    expect((await crearBien(IDS.ada, pf.id)).numero).toBe('PE-00000002');

    const vencida = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    await admin.proforma.update({
      where: { id: vencida.id },
      // Emitida el 24/01/2026 con 7 días de vigencia.
      data: {
        fechaEmision: new Date('2026-01-24T00:00:00Z'),
        fechaVencimiento: new Date('2026-01-31T00:00:00Z'),
      },
    });
    respuesta = await crear(IDS.ada, { proformaId: vencida.id });
    expect(respuesta.estado).toBe(409);
    expect(mensaje(respuesta.cuerpo)).toBe(
      `La proforma ${vencida.numero} venció el 31/01/2026: edítala y emítela de nuevo`,
    );
  });

  it('una proforma con pedido vigente no se anula', async () => {
    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    const pedido = await crearBien(IDS.ada, pf.id);
    const respuesta = await pedir(`/proformas/${pf.id}/anular`, {
      usuario: IDS.ada,
      metodo: 'POST',
      cuerpo: { motivo: 'Ya no va' },
    });
    expect(respuesta.estado).toBe(409);
    expect(mensaje(respuesta.cuerpo)).toBe(
      `Esta proforma tiene el pedido ${pedido.numero}: anúlalo primero`,
    );
  });
});

describe('Reserva de stock (ejemplo aprobado 3)', () => {
  it('con 25 kg, A reserva 20; B de 8 no alcanza; anulado A, B pasa', async () => {
    const a = await aprobado('20');
    expect(a).toMatchObject({ estado: 'aprobado', aprobacion: { por: { id: IDS.eli } } });

    const pfB = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '8' }]);
    const b = await crearBien(IDS.ada, pfB.id);
    const detalle = pedidoSchema.parse(
      (await pedir(`/pedidos/${b.id}`, { usuario: IDS.ada })).cuerpo,
    );
    expect(detalle.lineas[0]?.disponible).toBe('5');
    const rechazo = await accion(IDS.eli, b.id, 'aprobar');
    expect(rechazo.estado).toBe(409);
    expect(mensaje(rechazo.cuerpo)).toBe(
      'No alcanza P-00001: el pedido pide 8 kg y solo hay 5 kg disponibles en Almacén principal',
    );

    await accionBien(IDS.eli, a.id, 'anular');
    expect((await accionBien(IDS.eli, b.id, 'aprobar')).estado).toBe('aprobado');
  });

  it('la reserva es por almacén y suma las líneas repetidas de un producto', async () => {
    const pf = await proforma(IDS.ada, [
      { productoId: IDS.kilos, cantidad: '20' },
      { productoId: IDS.kilos, cantidad: '6' },
    ]);
    const pedido = await crearBien(IDS.ada, pf.id);
    const rechazo = await accion(IDS.ada, pedido.id, 'aprobar');
    expect(mensaje(rechazo.cuerpo)).toBe(
      'No alcanza P-00001: el pedido pide 26 kg y solo hay 25 kg disponibles en Almacén principal',
    );
    const pfTienda = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    const enTienda = await crearBien(IDS.ada, pfTienda.id, { almacenId: IDS.tienda });
    expect(mensaje((await accion(IDS.ada, enTienda.id, 'aprobar')).cuerpo)).toBe(
      'No alcanza P-00001: el pedido pide 1 kg y solo hay 0 kg disponibles en Tienda',
    );
  });

  it('de dos aprobaciones simultáneas de 20 kg, solo pasa una', async () => {
    const pedidos = [];
    for (let i = 0; i < 2; i++) {
      const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '20' }]);
      pedidos.push(await crearBien(IDS.ada, pf.id));
    }
    const respuestas = await Promise.all(pedidos.map((p) => accion(IDS.ada, p.id, 'aprobar')));
    expect(respuestas.map((r) => r.estado).sort()).toEqual([200, 409]);
    expect(
      await admin.pedido.count({ where: { empresaId: IDS.empresaP, estado: 'aprobado' } }),
    ).toBe(1);
  });

  it('no se aprueba dos veces ni se aprueba o anula un pedido anulado', async () => {
    const a = await aprobado('1');
    expect(mensaje((await accion(IDS.ada, a.id, 'aprobar')).cuerpo)).toBe(
      `El pedido ${a.numero} ya está aprobado`,
    );
    expect((await accion(IDS.ada, a.id, 'anular', {})).estado).toBe(400);
    await accionBien(IDS.ada, a.id, 'anular');
    expect(mensaje((await accion(IDS.ada, a.id, 'aprobar')).cuerpo)).toBe(
      `El pedido ${a.numero} está anulado`,
    );
    expect(mensaje((await accion(IDS.ada, a.id, 'anular', { motivo: 'Otra vez' })).cuerpo)).toBe(
      `El pedido ${a.numero} está anulado`,
    );
  });
});

describe('Las otras salidas respetan la reserva', () => {
  it('una salida por ajuste o una transferencia no toma lo reservado; la merma sí sale', async () => {
    await aprobado('20');
    const salida = await ajuste('salida', [{ productoId: IDS.kilos, cantidad: '6', lote: 'B' }]);
    expect(salida.estado).toBe(409);
    expect(mensaje(salida.cuerpo)).toBe(
      'De P-00001 quedan 5 kg libres en Almacén principal: 20 kg están reservados para pedidos aprobados',
    );
    const transferencia = await pedir('/transferencias', {
      usuario: IDS.ada,
      metodo: 'POST',
      cuerpo: {
        origenId: IDS.principal,
        destinoId: IDS.tienda,
        idSolicitud: randomUUID(),
        lineas: [{ productoId: IDS.kilos, cantidad: '6', lote: 'A' }],
      },
    });
    expect(transferencia.estado).toBe(409);
    // Lo libre sí sale, y lo vencido no cuenta para la reserva.
    expect(
      (await ajuste('salida', [{ productoId: IDS.kilos, cantidad: '5', lote: 'B' }])).estado,
    ).toBe(201);
    expect(
      (await ajuste('salida', [{ productoId: IDS.kilos, cantidad: '5', lote: 'V' }])).estado,
    ).toBe(201);
    expect(
      (await ajuste('merma', [{ productoId: IDS.kilos, cantidad: '1', lote: 'A' }])).estado,
    ).toBe(201);
  });
});

describe('Lista, búsqueda y auditoría', () => {
  it('busca por número de pedido o de proforma y por cliente, y filtra por estado', async () => {
    const a = await aprobado('1');
    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '2' }]);
    const b = await crearBien(IDS.ada, pf.id);
    const lista = async (consulta: string) =>
      respuestaPedidosSchema
        .parse((await pedir(`/pedidos?${consulta}`, { usuario: IDS.alma })).cuerpo)
        .elementos.map((p) => p.numero);
    expect(await lista('')).toEqual([b.numero, a.numero]);
    expect(await lista('estado=aprobado')).toEqual([a.numero]);
    expect(await lista('busqueda=pe-2')).toEqual([b.numero]);
    expect(await lista(`busqueda=${pf.numero}`)).toEqual([b.numero]);
    expect(await lista('busqueda=ficticio pedidos')).toHaveLength(2);
    expect(await lista('busqueda=20999995021')).toHaveLength(2);
  });

  it('registra crear, aprobar y anular con usuario y estados', async () => {
    const a = await aprobado('1');
    await accionBien(IDS.ada, a.id, 'anular');
    const registros = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidad: 'pedido', entidadId: a.id },
      orderBy: { fecha: 'asc' },
    });
    expect(registros.map((r) => [r.accion, r.usuarioId])).toEqual([
      ['crear_pedido', IDS.ada],
      ['aprobar_pedido', IDS.eli],
      ['anular_pedido', IDS.ada],
    ]);
    expect(registros[0]?.valorNuevo).toMatchObject({
      numero: a.numero,
      estado: 'Por aprobar',
      almacen: 'Almacén principal',
      total: 'S/ 25.96',
      lineas: 'P-00001 Base ficticia: 1 kg',
    });
    expect(registros[2]).toMatchObject({
      valorAnterior: { estado: 'Aprobado' },
      valorNuevo: { estado: 'Anulado', motivo: 'El cliente desistió' },
    });
  });
});

describe('Permisos', () => {
  it('el vendedor crea pedidos de sus proformas, pero no aprueba ni anula', async () => {
    const pf = await proforma(IDS.vito, [{ productoId: IDS.kilos, cantidad: '1' }]);
    const ajena = await crear(IDS.vale, { proformaId: pf.id });
    expect(ajena.estado).toBe(403);
    expect(mensaje(ajena.cuerpo)).toBe('Solo puedes crear pedidos de tus propias proformas');
    const pedido = await crearBien(IDS.vito, pf.id);
    expect((await accion(IDS.vito, pedido.id, 'aprobar')).estado).toBe(403);
    expect((await accion(IDS.vito, pedido.id, 'anular', { motivo: 'No va' })).estado).toBe(403);
    // El Encargado crea pedidos de proformas de otros.
    const otra = await proforma(IDS.vale, [{ productoId: IDS.kilos, cantidad: '1' }]);
    expect((await crear(IDS.eli, { proformaId: otra.id })).estado).toBe(201);
  });

  it('Almacén ve los pedidos, pero no los crea ni aprueba', async () => {
    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    expect((await crear(IDS.alma, { proformaId: pf.id })).estado).toBe(403);
    const pedido = await crearBien(IDS.ada, pf.id);
    expect((await pedir(`/pedidos/${pedido.id}`, { usuario: IDS.alma })).estado).toBe(200);
    expect((await accion(IDS.alma, pedido.id, 'aprobar')).estado).toBe(403);
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q no ve, aprueba, anula ni crea pedidos con datos de P', async () => {
    const pf = await proforma(IDS.ada, [{ productoId: IDS.kilos, cantidad: '1' }]);
    const pedido = await crearBien(IDS.ada, pf.id);
    expect((await pedir(`/pedidos/${pedido.id}`, { usuario: IDS.zoe })).estado).toBe(404);
    expect((await accion(IDS.zoe, pedido.id, 'aprobar')).estado).toBe(404);
    expect((await accion(IDS.zoe, pedido.id, 'anular', { motivo: 'Ajeno' })).estado).toBe(404);
    expect((await crear(IDS.zoe, { proformaId: pf.id, almacenId: IDS.almacenQ })).estado).toBe(404);
    const lista = respuestaPedidosSchema.parse(
      (await pedir('/pedidos', { usuario: IDS.zoe })).cuerpo,
    );
    expect(lista.total).toBe(0);
  });
});
