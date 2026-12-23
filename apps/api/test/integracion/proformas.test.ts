// Proformas: crear, editar, listar, precio sugerido (tarea 3d) y aprobar, rechazar y anular
// (tarea 3e), con PostgreSQL real.
import {
  diaEnLima,
  precioSugeridoSchema,
  proformaSchema,
  respuestaAuditoriaSchema,
  respuestaProformasSchema,
  sumarDias,
} from '@lotiva/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa X: Ximena (Administradora), Elena (Encargada), Vale y Vico (Vendedores) y
// Lola (Solo lectura). Empresa Y: Yago (Administrador).
const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaX: id('ae1'),
  empresaY: id('ae2'),
  ximena: id('aa1'),
  elena: id('aa2'),
  vale: id('aa3'),
  vico: id('aa4'),
  lola: id('aa5'),
  yago: id('aa6'),
  clienteX: id('ac1'),
  clienteX2: id('ac2'),
  clienteInactivo: id('ac3'),
  clienteY: id('ac4'),
  gramos: id('ab1'),
  kilos: id('ab2'),
  kilos2: id('ab3'),
  unidades: id('ab4'),
  inactivo: id('ab5'),
  productoY: id('ab6'),
} as const;

/** Los ejemplos aprobados: 400 g a 2.80, 15 kg a 42.00 y 0.50 kg a 360.00. */
const LINEAS = [
  { productoId: IDS.gramos, cantidad: '400', precio: '2.80' },
  { productoId: IDS.kilos, cantidad: '15', precio: '42' },
  { productoId: IDS.kilos2, cantidad: '0.50', precio: '360.00' },
];

const DATOS = {
  clienteId: IDS.clienteX,
  moneda: 'PEN',
  diasVigencia: 7,
  condicionPago: 'Contado',
  lineas: LINEAS,
};

let admin: PrismaClient;
let prueba: AppPrueba;

const crear = (quien: string, cuerpo: unknown = DATOS) =>
  prueba.pedir('/proformas', { usuario: quien, metodo: 'POST', cuerpo });

const crearBien = async (quien: string, cuerpo: unknown = DATOS) => {
  const { estado, cuerpo: respuesta } = await crear(quien, cuerpo);
  expect(estado, JSON.stringify(respuesta)).toBe(201);
  return proformaSchema.parse(respuesta);
};

const editar = (quien: string, idProforma: string, cuerpo: unknown) =>
  prueba.pedir(`/proformas/${idProforma}`, { usuario: quien, metodo: 'PUT', cuerpo });

const sugerido = async (quien: string, consulta: Record<string, string>) => {
  const { estado, cuerpo } = await prueba.pedir(
    `/proformas/precio-sugerido?${new URLSearchParams(consulta).toString()}`,
    { usuario: quien },
  );
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return precioSugeridoSchema.parse(cuerpo);
};

/** Marca proformas como aprobadas o anuladas directo en la base, para preparar una prueba. */
const marcarAprobadas = (ids: string[]) =>
  admin.proforma.updateMany({
    where: { id: { in: ids } },
    data: { estado: 'aprobada', revisadaPorId: IDS.elena, revisadaEn: new Date() },
  });
const marcarAnulada = (idProforma: string) =>
  admin.proforma.update({
    where: { id: idProforma },
    data: {
      estado: 'anulada',
      anuladaPorId: IDS.elena,
      anuladaEn: new Date(),
      motivoAnulacion: 'Preparación de la prueba',
    },
  });

/** Enviar a aprobación, aprobar, rechazar o anular. */
const accion = (
  quien: string,
  idProforma: string,
  nombre: 'enviar' | 'aprobar' | 'rechazar' | 'anular',
  cuerpo: unknown = {},
) => prueba.pedir(`/proformas/${idProforma}/${nombre}`, { usuario: quien, metodo: 'POST', cuerpo });

const accionBien = async (
  quien: string,
  idProforma: string,
  nombre: 'enviar' | 'aprobar' | 'rechazar' | 'anular',
  cuerpo: unknown = {},
) => {
  const { estado, cuerpo: respuesta } = await accion(quien, idProforma, nombre, cuerpo);
  expect(estado, JSON.stringify(respuesta)).toBe(200);
  return proformaSchema.parse(respuesta);
};

const listar = async (quien: string, filtro: Record<string, string> = {}) => {
  const { estado, cuerpo } = await prueba.pedir(
    `/proformas?${new URLSearchParams(filtro).toString()}`,
    { usuario: quien },
  );
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaProformasSchema.parse(cuerpo);
};

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesX = await crearEmpresaConRoles(admin, {
    id: IDS.empresaX,
    ruc: '20999999993',
    razonSocial: 'Empresa Prueba X S.A.C.',
  });
  const rolesY = await crearEmpresaConRoles(admin, {
    id: IDS.empresaY,
    ruc: '20999999994',
    razonSocial: 'Empresa Prueba Y S.A.C.',
  });
  const personas = [
    [IDS.ximena, 'Ximena', IDS.empresaX, rolesX.administrador],
    [IDS.elena, 'Elena', IDS.empresaX, rolesX.encargado],
    [IDS.vale, 'Vale', IDS.empresaX, rolesX.vendedor],
    [IDS.vico, 'Vico', IDS.empresaX, rolesX.vendedor],
    [IDS.lola, 'Lola', IDS.empresaX, rolesX.solo_lectura],
    [IDS.yago, 'Yago', IDS.empresaY, rolesY.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([idPersona, nombre]) => ({
      id: idPersona,
      correo: `${nombre.toLowerCase()}.proformas@ejemplo.test`,
      nombre: `${nombre} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.cliente.createMany({
    data: [
      {
        id: IDS.clienteX,
        empresaId: IDS.empresaX,
        tipoDocumento: 'ruc',
        numeroDocumento: '20999999995',
        nombre: 'Cliente Ficticio Uno S.A.C.',
        direccion: 'Av. Ficticia 123, Lima',
      },
      {
        id: IDS.clienteX2,
        empresaId: IDS.empresaX,
        tipoDocumento: 'dni',
        numeroDocumento: '99999991',
        nombre: 'Persona Ficticia Dos',
      },
      {
        id: IDS.clienteInactivo,
        empresaId: IDS.empresaX,
        tipoDocumento: 'dni',
        numeroDocumento: '99999992',
        nombre: 'Cliente Desactivado',
        activo: false,
      },
      {
        id: IDS.clienteY,
        empresaId: IDS.empresaY,
        tipoDocumento: 'dni',
        numeroDocumento: '99999993',
        nombre: 'Cliente de Y',
      },
    ],
  });
  await admin.producto.createMany({
    data: [
      { id: IDS.gramos, codigo: 'P-00001', nombre: 'Ácido ficticio', unidadBase: 'g' },
      { id: IDS.kilos, codigo: 'P-00002', nombre: 'Glicerina ficticia', unidadBase: 'kg' },
      { id: IDS.kilos2, codigo: 'P-00003', nombre: 'Cera ficticia', unidadBase: 'kg' },
      { id: IDS.unidades, codigo: 'P-00004', nombre: 'Frasco ficticio', unidadBase: 'unidad' },
      {
        id: IDS.inactivo,
        codigo: 'P-00005',
        nombre: 'Producto desactivado',
        unidadBase: 'kg',
        activo: false,
      },
    ].map((p) => ({ ...p, empresaId: IDS.empresaX })),
  });
  await admin.producto.create({
    data: {
      id: IDS.productoY,
      empresaId: IDS.empresaY,
      codigo: 'P-00001',
      nombre: 'Producto de Y',
      unidadBase: 'kg',
    },
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza sin proformas, sin configuración y sin precios de lista.
  const empresas = { in: [IDS.empresaX, IDS.empresaY] };
  await admin.proformaLinea.deleteMany({ where: { empresaId: empresas } });
  await admin.proforma.deleteMany({ where: { empresaId: empresas } });
  await admin.numeracion.deleteMany({ where: { empresaId: empresas } });
  await admin.configuracionProformas.deleteMany({ where: { empresaId: empresas } });
  await admin.auditoria.deleteMany({ where: { empresaId: empresas } });
  await admin.producto.updateMany({
    where: { empresaId: empresas },
    data: { precioLista: null, monedaPrecioLista: null },
  });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Crear proformas', () => {
  it('el Vendedor crea un borrador con los ejemplos aprobados de cálculo', async () => {
    const proforma = await crearBien(IDS.vale);
    const hoy = diaEnLima(new Date());
    expect(proforma).toMatchObject({
      numero: 'PF01-00000001',
      estado: 'borrador',
      cliente: {
        id: IDS.clienteX,
        tipoDocumento: 'ruc',
        numeroDocumento: '20999999995',
        nombre: 'Cliente Ficticio Uno S.A.C.',
        direccion: 'Av. Ficticia 123, Lima',
      },
      vendedor: { id: IDS.vale, nombre: 'Vale Prueba' },
      moneda: 'PEN',
      tipoCambio: null,
      fechaEmision: hoy,
      diasVigencia: 7,
      fechaVencimiento: sumarDias(hoy, 7),
      condicionPago: 'Contado',
      tasaIgv: '18',
      gravado: '1930.00',
      igv: '347.40',
      total: '2277.40',
    });
    expect(proforma.lineas).toEqual([
      {
        productoId: IDS.gramos,
        codigo: 'P-00001',
        descripcion: 'Ácido ficticio',
        unidad: 'g',
        cantidad: '400',
        precio: '2.8',
        importe: '1120.00',
      },
      {
        productoId: IDS.kilos,
        codigo: 'P-00002',
        descripcion: 'Glicerina ficticia',
        unidad: 'kg',
        cantidad: '15',
        precio: '42',
        importe: '630.00',
      },
      {
        productoId: IDS.kilos2,
        codigo: 'P-00003',
        descripcion: 'Cera ficticia',
        unidad: 'kg',
        cantidad: '0.5',
        precio: '360',
        importe: '180.00',
      },
    ]);
  });

  it('continúa la numeración configurada y usa su IGV; vigencia 0 vence el mismo día', async () => {
    await prueba.pedir('/proformas/configuracion', {
      usuario: IDS.ximena,
      metodo: 'PUT',
      cuerpo: {
        serie: 'PF01',
        siguienteNumero: 6028,
        tasaIgv: '10',
        diasVigencia: 0,
        condicionesPago: [],
      },
    });
    const proforma = await crearBien(IDS.vale, { ...DATOS, diasVigencia: 0 });
    expect(proforma).toMatchObject({
      numero: 'PF01-00006028',
      tasaIgv: '10',
      gravado: '1930.00',
      igv: '193.00',
      total: '2123.00',
    });
    expect(proforma.fechaVencimiento).toBe(proforma.fechaEmision);
    expect((await crearBien(IDS.vale)).numero).toBe('PF01-00006029');
  });

  it('diez proformas a la vez reciben números distintos y seguidos', async () => {
    const respuestas = await Promise.all(Array.from({ length: 10 }, () => crear(IDS.vale)));
    expect(respuestas.map((r) => r.estado)).toEqual(Array(10).fill(201));
    const numeros = respuestas.map((r) => proformaSchema.parse(r.cuerpo).numero).sort();
    expect(numeros).toEqual(
      Array.from({ length: 10 }, (_, i) => `PF01-${String(i + 1).padStart(8, '0')}`),
    );
  });

  it('en dólares guarda el tipo de cambio; los precios no se convierten', async () => {
    const proforma = await crearBien(IDS.vale, {
      ...DATOS,
      moneda: 'USD',
      tipoCambio: '3.751',
      lineas: [LINEAS[1]],
    });
    expect(proforma).toMatchObject({ moneda: 'USD', tipoCambio: '3.751', total: '743.40' });
  });

  it('guarda una copia: cambiar después el cliente o el producto no cambia la proforma', async () => {
    const proforma = await crearBien(IDS.vale);
    await admin.cliente.update({
      where: { id: IDS.clienteX },
      data: { nombre: 'Nombre Nuevo S.A.C.' },
    });
    await admin.producto.update({ where: { id: IDS.gramos }, data: { nombre: 'Otro nombre' } });
    try {
      const { cuerpo } = await prueba.pedir(`/proformas/${proforma.id}`, { usuario: IDS.vale });
      const guardada = proformaSchema.parse(cuerpo);
      expect(guardada.cliente.nombre).toBe('Cliente Ficticio Uno S.A.C.');
      expect(guardada.lineas[0]?.descripcion).toBe('Ácido ficticio');
    } finally {
      await admin.cliente.update({
        where: { id: IDS.clienteX },
        data: { nombre: 'Cliente Ficticio Uno S.A.C.' },
      });
      await admin.producto.update({
        where: { id: IDS.gramos },
        data: { nombre: 'Ácido ficticio' },
      });
    }
  });

  it('queda en la auditoría con su número y su detalle', async () => {
    await crearBien(IDS.vale, { ...DATOS, lineas: [LINEAS[0]] });
    const auditoria = respuestaAuditoriaSchema.parse(
      (await prueba.pedir('/auditoria', { usuario: IDS.ximena })).cuerpo,
    );
    expect(auditoria.elementos[0]).toMatchObject({
      tipo: 'crear_proforma',
      autor: { id: IDS.vale },
      objetivo: 'PF01-00000001 Cliente Ficticio Uno S.A.C.',
      detalle: [
        // Desde la tarea 3e la auditoría también guarda el estado.
        'Estado: Borrador',
        'Cliente: 20999999995 Cliente Ficticio Uno S.A.C.',
        'Moneda: PEN',
        'Días de vigencia: 7',
        'Condición de pago: Contado',
        'Productos: P-00001 Ácido ficticio: 400 g × 2.8',
        'Total: S/ 1,321.60',
      ],
    });
  });

  it('rechaza datos no válidos sin gastar número', async () => {
    const casos: [unknown, RegExp][] = [
      [{ ...DATOS, clienteId: IDS.clienteInactivo }, /desactivado/],
      [{ ...DATOS, clienteId: IDS.clienteY }, /no existe en esta empresa/],
      [{ ...DATOS, lineas: [{ ...LINEAS[0], productoId: IDS.inactivo }] }, /desactivado/],
      [{ ...DATOS, lineas: [{ ...LINEAS[0], productoId: IDS.productoY }] }, /no existe/],
      [
        { ...DATOS, lineas: [{ productoId: IDS.unidades, cantidad: '2.5', precio: '3' }] },
        /Las unidades van enteras/,
      ],
      [{ ...DATOS, moneda: 'USD' }, /tipo de cambio/],
      [{ ...DATOS, lineas: [] }, /al menos un producto/],
      [{ ...DATOS, lineas: [{ ...LINEAS[0], precio: '1.23456' }] }, /4 decimales/],
    ];
    for (const [cuerpo, mensaje] of casos) {
      const { estado, cuerpo: respuesta } = await crear(IDS.vale, cuerpo);
      expect(estado, JSON.stringify(cuerpo)).toBe(400);
      expect(JSON.stringify(respuesta)).toMatch(mensaje);
    }
    expect((await crearBien(IDS.vale)).numero).toBe('PF01-00000001');
  });

  it('Solo lectura ve proformas pero no crea; sin sesión no hay acceso', async () => {
    await crearBien(IDS.vale);
    expect((await listar(IDS.lola)).total).toBe(1);
    expect((await crear(IDS.lola)).estado).toBe(403);
    expect((await prueba.pedir('/proformas')).estado).toBe(401);
  });

  it('no se puede configurar un siguiente número ya usado en la serie', async () => {
    await crearBien(IDS.vale);
    await crearBien(IDS.vale);
    const cambio = (siguienteNumero: number) =>
      prueba.pedir('/proformas/configuracion', {
        usuario: IDS.ximena,
        metodo: 'PUT',
        cuerpo: {
          serie: 'PF01',
          siguienteNumero,
          tasaIgv: '18',
          diasVigencia: 0,
          condicionesPago: [],
        },
      });
    const { estado, cuerpo } = await cambio(2);
    expect(estado).toBe(400);
    expect(JSON.stringify(cuerpo)).toContain('La PF01-00000002 ya existe');
    expect((await cambio(3)).estado).toBe(200);
  });
});

describe('Editar proformas', () => {
  it('el dueño edita su borrador: se recalcula y la auditoría guarda solo lo que cambió', async () => {
    const creada = await crearBien(IDS.vale);
    const { estado, cuerpo } = await editar(IDS.vale, creada.id, {
      ...DATOS,
      clienteId: IDS.clienteX2,
      lineas: [{ ...LINEAS[0], cantidad: '500' }],
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    const editada = proformaSchema.parse(cuerpo);
    expect(editada).toMatchObject({
      numero: creada.numero,
      fechaEmision: creada.fechaEmision,
      cliente: { id: IDS.clienteX2, nombre: 'Persona Ficticia Dos', direccion: null },
      gravado: '1400.00',
      igv: '252.00',
      total: '1652.00',
    });
    expect(editada.lineas).toHaveLength(1);

    const registro = await admin.auditoria.findFirstOrThrow({
      where: { empresaId: IDS.empresaX, accion: 'editar_proforma' },
      select: { valorAnterior: true, valorNuevo: true },
    });
    expect(Object.keys(registro.valorNuevo as object).sort()).toEqual([
      'cliente',
      'lineas',
      'total',
    ]);
  });

  it('el Vendedor no edita proformas de otro; el Encargado y el Administrador sí', async () => {
    const deVale = await crearBien(IDS.vale);
    const cambio = { ...DATOS, condicionPago: 'Crédito 30 días' };
    const intento = await editar(IDS.vico, deVale.id, cambio);
    expect(intento.estado).toBe(403);
    expect(JSON.stringify(intento.cuerpo)).toContain('Solo puedes editar tus propias proformas');
    expect((await editar(IDS.lola, deVale.id, cambio)).estado).toBe(403);
    expect((await editar(IDS.elena, deVale.id, cambio)).estado).toBe(200);
    expect((await editar(IDS.ximena, deVale.id, { ...cambio, diasVigencia: 3 })).estado).toBe(200);
    // El vendedor sigue siendo quien la creó.
    const { cuerpo } = await prueba.pedir(`/proformas/${deVale.id}`, { usuario: IDS.vale });
    expect(proformaSchema.parse(cuerpo).vendedor.id).toBe(IDS.vale);
  });

  it('una proforma anulada o enviada ya no se edita', async () => {
    const anulada = await crearBien(IDS.vale);
    await marcarAnulada(anulada.id);
    const enviada = await crearBien(IDS.vale);
    await marcarAprobadas([enviada.id]);
    await admin.proforma.update({ where: { id: enviada.id }, data: { estado: 'enviada' } });
    for (const proforma of [anulada, enviada]) {
      const { estado, cuerpo } = await editar(IDS.ximena, proforma.id, DATOS);
      expect(estado).toBe(409);
      expect(JSON.stringify(cuerpo)).toContain('ya no se puede editar');
    }
  });
});

describe('Listado', () => {
  it('busca por número, cliente o documento y filtra por estado, vendedor y fecha', async () => {
    const primera = await crearBien(IDS.vale);
    await crearBien(IDS.vico, { ...DATOS, clienteId: IDS.clienteX2 });
    await marcarAprobadas([primera.id]);
    const hoy = diaEnLima(new Date());

    const todas = await listar(IDS.lola);
    expect(todas.total).toBe(2);
    expect(todas.vendedores.map((v) => v.nombre)).toEqual(['Vale Prueba', 'Vico Prueba']);
    expect(todas.elementos.find((p) => p.id === primera.id)).toEqual({
      id: primera.id,
      numero: 'PF01-00000001',
      estado: 'aprobada',
      cliente: { id: IDS.clienteX, nombre: 'Cliente Ficticio Uno S.A.C.' },
      vendedor: { id: IDS.vale, nombre: 'Vale Prueba' },
      moneda: 'PEN',
      fechaEmision: hoy,
      fechaVencimiento: sumarDias(hoy, 7),
      total: '2277.40',
    });

    const numeros = async (filtro: Record<string, string>) =>
      (await listar(IDS.lola, filtro)).elementos.map((p) => p.numero).sort();
    expect(await numeros({ busqueda: 'PF01-00000002' })).toEqual(['PF01-00000002']);
    expect(await numeros({ busqueda: '00000001' })).toEqual(['PF01-00000001']);
    expect(await numeros({ busqueda: 'persona ficticia' })).toEqual(['PF01-00000002']);
    expect(await numeros({ busqueda: '20999999995' })).toEqual(['PF01-00000001']);
    expect(await numeros({ estado: 'borrador' })).toEqual(['PF01-00000002']);
    expect(await numeros({ vendedorId: IDS.vale })).toEqual(['PF01-00000001']);
    expect(await numeros({ desde: hoy, hasta: hoy })).toHaveLength(2);
    expect(await numeros({ desde: sumarDias(hoy, 1) })).toEqual([]);
  });
});

describe('Precio sugerido', () => {
  const consulta = (productoId: string, extra: Record<string, string> = {}) => ({
    clienteId: IDS.clienteX,
    productoId,
    moneda: 'PEN',
    ...extra,
  });

  it('sin historial ni precio de lista, no propone nada', async () => {
    expect(await sugerido(IDS.vale, consulta(IDS.kilos))).toEqual({ origen: 'ninguno' });
  });

  it('propone el precio de lista solo si está en la misma moneda', async () => {
    await admin.producto.update({
      where: { id: IDS.kilos },
      data: { precioLista: '45.5', monedaPrecioLista: 'PEN' },
    });
    expect(await sugerido(IDS.vale, consulta(IDS.kilos))).toEqual({
      origen: 'lista',
      precio: '45.5',
    });
    expect(await sugerido(IDS.vale, consulta(IDS.kilos, { moneda: 'USD' }))).toEqual({
      origen: 'ninguno',
    });
  });

  it('prefiere el de la última proforma aprobada a ese cliente, en esa moneda', async () => {
    await admin.producto.update({
      where: { id: IDS.kilos },
      data: { precioLista: '45.5', monedaPrecioLista: 'PEN' },
    });
    const conPrecio = (precio: string, extra: object = {}) => ({
      ...DATOS,
      lineas: [{ productoId: IDS.kilos, cantidad: '1', precio }],
      ...extra,
    });
    const aprobada = await crearBien(IDS.vale, conPrecio('40'));
    const otraAprobada = await crearBien(IDS.vale, conPrecio('41'));
    // No cuentan: un borrador, otra moneda ni otro cliente.
    await crearBien(IDS.vale, conPrecio('1'));
    const enDolares = await crearBien(
      IDS.vale,
      conPrecio('2', { moneda: 'USD', tipoCambio: '3.7' }),
    );
    const otroCliente = await crearBien(IDS.vale, conPrecio('3', { clienteId: IDS.clienteX2 }));
    await marcarAprobadas([aprobada.id, otraAprobada.id, enDolares.id, otroCliente.id]);

    expect(await sugerido(IDS.vale, consulta(IDS.kilos))).toEqual({
      origen: 'ultima_proforma',
      precio: '41',
      numero: otraAprobada.numero,
      fechaEmision: otraAprobada.fechaEmision,
    });
    expect(await sugerido(IDS.vale, consulta(IDS.kilos, { moneda: 'USD' }))).toMatchObject({
      origen: 'ultima_proforma',
      precio: '2',
    });
    // Enviada y aceptada también cuentan; anulada no.
    await marcarAnulada(otraAprobada.id);
    expect(await sugerido(IDS.vale, consulta(IDS.kilos))).toMatchObject({ precio: '40' });
  });

  it('Solo lectura no lo consulta; otra empresa no ve el historial', async () => {
    const { estado } = await prueba.pedir(
      `/proformas/precio-sugerido?${new URLSearchParams(consulta(IDS.kilos)).toString()}`,
      { usuario: IDS.lola },
    );
    expect(estado).toBe(403);
    const { estado: deOtra } = await prueba.pedir(
      `/proformas/precio-sugerido?${new URLSearchParams(consulta(IDS.kilos)).toString()}`,
      { usuario: IDS.yago },
    );
    expect(deOtra).toBe(404);
  });
});

describe('Aprobar, rechazar y anular', () => {
  const textoAuditoria = async (idProforma: string) =>
    (
      await admin.auditoria.findMany({
        where: { entidadId: idProforma, accion: 'cambiar_estado_proforma' },
        orderBy: { fecha: 'asc' },
        select: { usuarioId: true, valorAnterior: true, valorNuevo: true },
      })
    ).map((fila) => ({ ...fila }));

  it('el Vendedor la envía, el Encargado la aprueba y queda en la auditoría', async () => {
    const creada = await crearBien(IDS.vale);
    const enviada = await accionBien(IDS.vale, creada.id, 'enviar');
    expect(enviada.estado).toBe('por_aprobar');
    expect(enviada.revision).toBeNull();

    const aprobada = await accionBien(IDS.elena, creada.id, 'aprobar', {
      actualizadoEn: enviada.actualizadoEn,
    });
    expect(aprobada).toMatchObject({
      estado: 'aprobada',
      revision: { por: { id: IDS.elena, nombre: 'Elena Prueba' }, motivo: null },
      anulacion: null,
      total: '2277.40',
    });
    expect(await textoAuditoria(creada.id)).toEqual([
      {
        usuarioId: IDS.vale,
        valorAnterior: { estado: 'Borrador' },
        valorNuevo: { estado: 'Por aprobar' },
      },
      {
        usuarioId: IDS.elena,
        valorAnterior: { estado: 'Por aprobar' },
        valorNuevo: { estado: 'Aprobada' },
      },
    ]);
  });

  it('nadie aprueba ni rechaza su propia proforma; otro con permiso sí', async () => {
    const creada = await crearBien(IDS.elena);
    const enviada = await accionBien(IDS.elena, creada.id, 'enviar');
    const version = { actualizadoEn: enviada.actualizadoEn };
    for (const nombre of ['aprobar', 'rechazar'] as const) {
      const { estado, cuerpo } = await accion(IDS.elena, creada.id, nombre, {
        ...version,
        motivo: 'Me equivoqué',
      });
      expect(estado).toBe(403);
      expect(JSON.stringify(cuerpo)).toContain('tu propia proforma');
    }
    expect((await accionBien(IDS.ximena, creada.id, 'aprobar', version)).estado).toBe('aprobada');
  });

  it('el Vendedor no aprueba ni anula; Solo lectura y otro vendedor no la envían', async () => {
    const creada = await crearBien(IDS.vale);
    expect((await accion(IDS.lola, creada.id, 'enviar')).estado).toBe(403);
    const deOtro = await accion(IDS.vico, creada.id, 'enviar');
    expect(deOtro.estado).toBe(403);
    expect(JSON.stringify(deOtro.cuerpo)).toContain('tus propias proformas');
    // El Encargado puede enviar la de otro vendedor (tiene "editar proformas de otros").
    const enviada = await accionBien(IDS.elena, creada.id, 'enviar');
    const version = { actualizadoEn: enviada.actualizadoEn };
    expect((await accion(IDS.vico, creada.id, 'aprobar', version)).estado).toBe(403);
    expect((await accion(IDS.vico, creada.id, 'anular', { motivo: 'No va' })).estado).toBe(403);
    expect((await accion(IDS.vale, creada.id, 'anular', { motivo: 'No va' })).estado).toBe(403);
  });

  it('solo se aprueba lo que está por aprobar, y solo se envía un borrador', async () => {
    const creada = await crearBien(IDS.vale);
    const aprobarBorrador = await accion(IDS.elena, creada.id, 'aprobar', {
      actualizadoEn: creada.actualizadoEn,
    });
    expect(aprobarBorrador.estado).toBe(409);
    expect(JSON.stringify(aprobarBorrador.cuerpo)).toContain('no está por aprobar');
    await accionBien(IDS.vale, creada.id, 'enviar');
    const otraVez = await accion(IDS.vale, creada.id, 'enviar');
    expect(otraVez.estado).toBe(409);
    expect(JSON.stringify(otraVez.cuerpo)).toContain('Solo se envía un borrador');
  });

  it('no aprueba una versión vieja: si cambió mientras la revisaba, hay que volver a verla', async () => {
    const creada = await crearBien(IDS.vale);
    const enviada = await accionBien(IDS.vale, creada.id, 'enviar');
    const vista = enviada.actualizadoEn;
    // El vendedor cambia la cantidad mientras el Encargado la revisa.
    const { estado } = await editar(IDS.vale, creada.id, {
      ...DATOS,
      lineas: [{ productoId: IDS.kilos, cantidad: '99', precio: '42' }],
    });
    expect(estado).toBe(200);
    const vieja = await accion(IDS.elena, creada.id, 'aprobar', { actualizadoEn: vista });
    expect(vieja.estado).toBe(409);
    expect(JSON.stringify(vieja.cuerpo)).toContain('cambió mientras la revisabas');
    const sinVersion = await accion(IDS.elena, creada.id, 'aprobar', {});
    expect(sinVersion.estado).toBe(400);
  });

  it('dos aprobaciones a la vez: solo una pasa', async () => {
    const creada = await crearBien(IDS.vale);
    const enviada = await accionBien(IDS.vale, creada.id, 'enviar');
    const version = { actualizadoEn: enviada.actualizadoEn };
    const resultados = await Promise.all([
      accion(IDS.elena, creada.id, 'aprobar', version),
      accion(IDS.ximena, creada.id, 'aprobar', version),
    ]);
    expect(resultados.map((r) => r.estado).sort()).toEqual([200, 409]);
  });

  it('rechazar pide motivo; al corregirla vuelve a Por aprobar sin la revisión anterior', async () => {
    const creada = await crearBien(IDS.vale);
    const enviada = await accionBien(IDS.vale, creada.id, 'enviar');
    const version = { actualizadoEn: enviada.actualizadoEn };
    expect((await accion(IDS.elena, creada.id, 'rechazar', version)).estado).toBe(400);
    const rechazada = await accionBien(IDS.elena, creada.id, 'rechazar', {
      ...version,
      motivo: '  El precio está muy bajo ',
    });
    expect(rechazada).toMatchObject({
      estado: 'rechazada',
      revision: { por: { id: IDS.elena }, motivo: 'El precio está muy bajo' },
    });
    expect((await textoAuditoria(creada.id)).at(-1)).toEqual({
      usuarioId: IDS.elena,
      valorAnterior: { estado: 'Por aprobar' },
      valorNuevo: { estado: 'Rechazada', motivo: 'El precio está muy bajo' },
    });

    const { estado, cuerpo } = await editar(IDS.vale, creada.id, {
      ...DATOS,
      lineas: [{ productoId: IDS.kilos, cantidad: '15', precio: '45' }],
    });
    expect(estado).toBe(200);
    expect(proformaSchema.parse(cuerpo)).toMatchObject({ estado: 'por_aprobar', revision: null });
  });

  it('editar una aprobada la devuelve a Por aprobar y deja de ser precio de referencia', async () => {
    const creada = await crearBien(IDS.vale, {
      ...DATOS,
      lineas: [{ productoId: IDS.kilos, cantidad: '1', precio: '40' }],
    });
    const enviada = await accionBien(IDS.vale, creada.id, 'enviar');
    await accionBien(IDS.elena, creada.id, 'aprobar', { actualizadoEn: enviada.actualizadoEn });
    const consulta = { clienteId: IDS.clienteX, productoId: IDS.kilos, moneda: 'PEN' };
    expect(await sugerido(IDS.vale, consulta)).toMatchObject({ precio: '40' });

    const { estado, cuerpo } = await editar(IDS.vale, creada.id, {
      ...DATOS,
      lineas: [{ productoId: IDS.kilos, cantidad: '1', precio: '38' }],
    });
    expect(estado).toBe(200);
    expect(proformaSchema.parse(cuerpo)).toMatchObject({ estado: 'por_aprobar', revision: null });
    expect(await sugerido(IDS.vale, consulta)).toEqual({ origen: 'ninguno' });
    const edicion = await admin.auditoria.findFirst({
      where: { entidadId: creada.id, accion: 'editar_proforma' },
      select: { valorAnterior: true, valorNuevo: true },
    });
    expect(edicion?.valorAnterior).toMatchObject({ estado: 'Aprobada' });
    expect(edicion?.valorNuevo).toMatchObject({ estado: 'Por aprobar' });
  });

  it('el Encargado anula con motivo; anulada no se envía, no se edita ni se anula otra vez', async () => {
    const creada = await crearBien(IDS.vale);
    expect((await accion(IDS.elena, creada.id, 'anular', { motivo: '' })).estado).toBe(400);
    const anulada = await accionBien(IDS.elena, creada.id, 'anular', {
      motivo: 'El cliente ya no lo necesita',
    });
    expect(anulada).toMatchObject({
      estado: 'anulada',
      anulacion: { por: { id: IDS.elena }, motivo: 'El cliente ya no lo necesita' },
    });
    expect((await accion(IDS.elena, creada.id, 'anular', { motivo: 'Otra vez' })).estado).toBe(409);
    expect((await accion(IDS.vale, creada.id, 'enviar')).estado).toBe(409);
    expect((await editar(IDS.vale, creada.id, DATOS)).estado).toBe(409);
    expect((await textoAuditoria(creada.id)).at(-1)).toEqual({
      usuarioId: IDS.elena,
      valorAnterior: { estado: 'Borrador' },
      valorNuevo: { estado: 'Anulada', motivo: 'El cliente ya no lo necesita' },
    });
  });

  it('en la base: quien la creó no puede figurar como quien la aprobó', async () => {
    const creada = await crearBien(IDS.vale);
    await expect(
      admin.proforma.update({
        where: { id: creada.id },
        data: { estado: 'aprobada', revisadaPorId: IDS.vale, revisadaEn: new Date() },
      }),
    ).rejects.toThrow(/proformas_revisor_distinto/);
    await expect(
      admin.proforma.update({ where: { id: creada.id }, data: { estado: 'anulada' } }),
    ).rejects.toThrow(/proformas_anulacion/);
  });
});

describe('PDF', () => {
  // PNG de 1×1 píxel, como logo de prueba.
  const PNG = Uint8Array.from(
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    ),
  );
  const pdf = async (quien: string, idProforma: string) => {
    const respuesta = await prueba.pedir(`/proformas/${idProforma}/pdf`, { usuario: quien });
    const texto =
      respuesta.cuerpo instanceof Uint8Array
        ? Buffer.from(respuesta.cuerpo).toString('latin1')
        : JSON.stringify(respuesta.cuerpo);
    return { ...respuesta, texto };
  };
  const paginas = (texto: string) => (texto.match(/\/Type \/Page\b(?!s)/g) ?? []).length;

  afterEach(async () => {
    await admin.empresa.update({ where: { id: IDS.empresaX }, data: { logoRuta: null } });
  });

  it('cualquiera que ve proformas descarga el PDF, con logo y textos de la empresa', async () => {
    const configuracion = await prueba.pedir('/proformas/configuracion', {
      usuario: IDS.ximena,
      metodo: 'PUT',
      cuerpo: {
        serie: 'PF01',
        siguienteNumero: 1,
        tasaIgv: '18',
        diasVigencia: 7,
        condicionesPago: [],
        textoEncabezado: '  Insumos ficticios para pruebas ',
        textoPie: 'Cuenta ficticia 000-000000',
      },
    });
    expect(configuracion.estado, JSON.stringify(configuracion.cuerpo)).toBe(200);
    expect(configuracion.cuerpo).toMatchObject({
      textoEncabezado: 'Insumos ficticios para pruebas',
      textoPie: 'Cuenta ficticia 000-000000',
    });
    prueba.almacen.archivos.set('x/logo.png', { datos: PNG, tipo: 'image/png' });
    await admin.empresa.update({ where: { id: IDS.empresaX }, data: { logoRuta: 'x/logo.png' } });

    const creada = await crearBien(IDS.vale);
    for (const quien of [IDS.vale, IDS.lola, IDS.elena]) {
      const { estado, tipo, texto } = await pdf(quien, creada.id);
      expect(estado).toBe(200);
      expect(tipo).toBe('application/pdf');
      expect(texto.startsWith('%PDF-')).toBe(true);
      expect(texto).toContain('/Subtype /Image');
      expect(paginas(texto)).toBe(1);
    }
  });

  it('con cientos de productos sigue en más hojas; un logo que no se puede usar no lo impide', async () => {
    prueba.almacen.archivos.set('x/logo.webp', {
      datos: Uint8Array.from([1, 2, 3]),
      tipo: 'image/webp',
    });
    await admin.empresa.update({ where: { id: IDS.empresaX }, data: { logoRuta: 'x/logo.webp' } });
    const lineas = Array.from({ length: 150 }, (_, i) => ({
      productoId: IDS.kilos,
      cantidad: String(i + 1),
      precio: '1.5',
    }));
    const creada = await crearBien(IDS.vale, { ...DATOS, lineas });
    const { estado, texto } = await pdf(IDS.vale, creada.id);
    expect(estado).toBe(200);
    expect(texto).not.toContain('/Subtype /Image');
    expect(paginas(texto)).toBeGreaterThan(2);
  });

  it('otra empresa no descarga el PDF; sin permiso de ver proformas, tampoco', async () => {
    const creada = await crearBien(IDS.vale);
    expect((await pdf(IDS.yago, creada.id)).estado).toBe(404);
    const lectura = await admin.rol.findFirstOrThrow({
      where: { empresaId: IDS.empresaX, codigo: 'solo_lectura' },
    });
    await admin.rolPermiso.delete({
      where: { rolId_permiso: { rolId: lectura.id, permiso: 'proformas.ver' } },
    });
    try {
      expect((await pdf(IDS.lola, creada.id)).estado).toBe(403);
    } finally {
      await admin.rolPermiso.create({
        data: { empresaId: IDS.empresaX, rolId: lectura.id, permiso: 'proformas.ver' },
      });
    }
  });
});

describe('Aislamiento entre empresas', () => {
  it('Y no ve, no abre ni edita las proformas de X', async () => {
    const deX = await crearBien(IDS.vale);
    expect((await listar(IDS.yago)).total).toBe(0);
    expect((await prueba.pedir(`/proformas/${deX.id}`, { usuario: IDS.yago })).estado).toBe(404);
    expect((await editar(IDS.yago, deX.id, { ...DATOS, clienteId: IDS.clienteY })).estado).toBe(
      404,
    );
    expect((await accion(IDS.yago, deX.id, 'enviar')).estado).toBe(404);
    expect(
      (await accion(IDS.yago, deX.id, 'aprobar', { actualizadoEn: deX.actualizadoEn })).estado,
    ).toBe(404);
    expect((await accion(IDS.yago, deX.id, 'anular', { motivo: 'No es mía' })).estado).toBe(404);
  });

  it('en la base (RLS): la API de Y no lee ni cambia proformas ni líneas de X', async () => {
    const deX = await crearBien(IDS.vale);
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const contexto = { empresaId: IDS.empresaY, usuarioId: IDS.yago };
      const [proformas, lineas] = await bd.enEmpresa(contexto, (tx) =>
        Promise.all([tx.proforma.findMany(), tx.proformaLinea.findMany()]),
      );
      expect(proformas).toEqual([]);
      expect(lineas).toEqual([]);
      const cambiadas = await bd.enEmpresa(contexto, (tx) =>
        tx.proforma.updateMany({ where: { id: deX.id }, data: { estado: 'anulada' } }),
      );
      expect(cambiadas.count).toBe(0);
      const borradas = await bd.enEmpresa(contexto, (tx) =>
        tx.proformaLinea.deleteMany({ where: { proformaId: deX.id } }),
      );
      expect(borradas.count).toBe(0);
    } finally {
      await bd.onModuleDestroy();
    }
  });

  it('la API no puede borrar proformas, ni en su propia empresa', async () => {
    const deX = await crearBien(IDS.vale);
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      await expect(
        bd.enEmpresa({ empresaId: IDS.empresaX, usuarioId: IDS.ximena }, (tx) =>
          tx.proforma.deleteMany({ where: { id: deX.id } }),
        ),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
