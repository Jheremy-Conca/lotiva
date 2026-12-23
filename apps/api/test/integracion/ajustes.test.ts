// Ajustes de stock (paso 4, tarea 4d), con PostgreSQL real. Ejemplos aprobados:
// 1 (costo promedio y salida al promedio), 2 (primero en entrar, primero en salir),
// 3 (stock con operaciones simultáneas) y 6 (aislamiento).
// Permisos según la tabla aprobada: ajustan Administrador, Encargado y Almacén; solo
// Administrador y Encargado ven costos. Todos ven la lista.
import {
  ajusteSchema,
  proponerLotes,
  respuestaAjustesSchema,
  respuestaLotesDisponiblesSchema,
  type Ajuste,
  type TipoAjuste,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa P: Ada (Administradora), Eva (Encargada), Alma (Almacén), Vito (Vendedor) y
// Lea (Solo lectura). Empresa Q: Zoe (Administradora).
const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('f01'),
  empresaQ: id('f02'),
  ada: id('f11'),
  eva: id('f12'),
  alma: id('f13'),
  vito: id('f14'),
  lea: id('f15'),
  zoe: id('f16'),
  almacen: id('f31'),
  inactivo: id('f32'),
  almacenQ: id('f33'),
  kilos: id('f41'),
  unidades: id('f43'),
  productoQ: id('f44'),
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const mensaje = (cuerpo: unknown) => (cuerpo as { message?: unknown }).message;

interface Linea {
  productoId?: string;
  cantidad: string;
  lote: string;
  vencimiento?: string;
  costoUnitario?: string;
}

function cuerpoAjuste(tipo: TipoAjuste, lineas: Linea[], extra: Record<string, unknown> = {}) {
  return {
    tipo,
    almacenId: IDS.almacen,
    idSolicitud: randomUUID(),
    motivo: 'Conteo físico',
    lineas: lineas.map((l) => ({
      productoId: l.productoId ?? IDS.kilos,
      cantidad: l.cantidad,
      lote: l.lote,
      vencimiento: l.vencimiento ?? '',
      costoUnitario: l.costoUnitario ?? '',
    })),
    ...extra,
  };
}

async function ajustar(quien: string, cuerpo: object) {
  return pedir('/ajustes', { usuario: quien, metodo: 'POST', cuerpo });
}

async function ajustarOk(
  quien: string,
  tipo: TipoAjuste,
  lineas: Linea[],
  extra: Record<string, unknown> = {},
): Promise<Ajuste> {
  const { estado, cuerpo } = await ajustar(quien, cuerpoAjuste(tipo, lineas, extra));
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return ajusteSchema.parse(cuerpo);
}

const texto = (valor: { toFixed(): string }) => valor.toFixed();

/** Stock y costo promedio del producto, y stock de cada lote, leídos directo de la base. */
async function stock(productoId: string) {
  const costo = await admin.costoProducto.findUnique({
    where: { empresaId_productoId: { empresaId: IDS.empresaP, productoId } },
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
      motivo: true,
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
    motivo: m.motivo,
  }));
}

/** Lotes A (10 kg a S/ 20, vence jun-2027) y luego B (15 kg a S/ 24, vence mar-2027). */
async function lotesAyB(): Promise<void> {
  await ajustarOk(IDS.ada, 'inventario_inicial', [
    { cantidad: '10', lote: 'A', vencimiento: '2027-06-30', costoUnitario: '20' },
  ]);
  await ajustarOk(IDS.ada, 'inventario_inicial', [
    { cantidad: '15', lote: 'B', vencimiento: '2027-03-31', costoUnitario: '24' },
  ]);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999996021',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999996022',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.ajuste@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.eva, correo: 'eva.ajuste@ejemplo.test', nombre: 'Eva Prueba' },
      { id: IDS.alma, correo: 'alma.ajuste@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.ajuste@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.ajuste@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.ajuste@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.ada, rolId: rolesP.administrador },
      { empresaId: IDS.empresaP, usuarioId: IDS.eva, rolId: rolesP.encargado },
      { empresaId: IDS.empresaP, usuarioId: IDS.alma, rolId: rolesP.almacen },
      { empresaId: IDS.empresaP, usuarioId: IDS.vito, rolId: rolesP.vendedor },
      { empresaId: IDS.empresaP, usuarioId: IDS.lea, rolId: rolesP.solo_lectura },
      { empresaId: IDS.empresaQ, usuarioId: IDS.zoe, rolId: rolesQ.administrador },
    ],
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.almacen, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
      { id: IDS.inactivo, empresaId: IDS.empresaP, nombre: 'Almacén cerrado', activo: false },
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
        id: IDS.unidades,
        empresaId: IDS.empresaP,
        codigo: 'P-00003',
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
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza sin ajustes, stock ni numeración.
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.ajusteLinea.deleteMany({ where: { empresaId } });
  await admin.ajuste.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Entradas y costo promedio (ejemplo aprobado 1)', () => {
  it('inventario inicial: suma el lote a su costo y deja el kardex', async () => {
    const ajuste = await ajustarOk(IDS.ada, 'inventario_inicial', [
      { cantidad: '10', lote: 'a-1', vencimiento: '2027-06-30', costoUnitario: '20' },
    ]);
    expect(ajuste).toMatchObject({
      numero: 'AJ-00000001',
      tipo: 'inventario_inicial',
      almacen: { id: IDS.almacen, nombre: 'Almacén principal' },
      motivo: 'Conteo físico',
      costoTotal: '200.00',
      creadoPor: { id: IDS.ada, nombre: 'Ada Prueba' },
      lineas: [
        {
          codigo: 'P-00001',
          descripcion: 'Base ficticia',
          unidad: 'kg',
          cantidad: '10',
          lote: 'A-1',
          vencimiento: '2027-06-30',
          costoUnitario: '20.0000',
          costoTotal: '200.00',
        },
      ],
    });
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '10',
      promedio: '20.0000',
      lotes: { 'A-1': '10' },
    });
    expect(await kardex(IDS.kilos)).toEqual([
      {
        tipo: 'inventario_inicial',
        lote: 'A-1',
        cantidad: '10',
        costoUnitario: '20.0000',
        costoTotal: '200.00',
        saldoLote: '10',
        saldoProducto: '10',
        costoPromedio: '20.0000',
        motivo: 'Conteo físico',
      },
    ]);
  });

  it('10 kg a S/ 20, 15 kg a S/ 24 y 5 kg a S/ 26.25 dejan S/ 23.0417; 8 kg salen a S/ 184.33', async () => {
    await lotesAyB();
    expect((await stock(IDS.kilos)).promedio).toBe('22.4000');
    // 5 kg a US$ 7 con TC 3.750 son S/ 26.25 el kg.
    await ajustarOk(IDS.ada, 'entrada', [{ cantidad: '5', lote: 'C', costoUnitario: '26.25' }]);
    expect((await stock(IDS.kilos)).promedio).toBe('23.0417');

    const salida = await ajustarOk(IDS.ada, 'salida', [{ cantidad: '8', lote: 'A' }], {
      motivo: 'Uso interno',
    });
    expect(salida).toMatchObject({
      tipo: 'salida',
      costoTotal: '184.33',
      lineas: [{ cantidad: '8', lote: 'A', costoUnitario: '23.0417', costoTotal: '184.33' }],
    });
    // La salida no cambia el promedio.
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '22',
      promedio: '23.0417',
      lotes: { A: '2', B: '15', C: '5' },
    });
    expect((await kardex(IDS.kilos)).at(-1)).toEqual({
      tipo: 'ajuste_salida',
      lote: 'A',
      cantidad: '-8',
      costoUnitario: '23.0417',
      costoTotal: '-184.33',
      saldoLote: '2',
      saldoProducto: '22',
      costoPromedio: '23.0417',
      motivo: 'Uso interno',
    });
  });

  it('una entrada sin costo entra al costo promedio', async () => {
    await lotesAyB();
    const ajuste = await ajustarOk(IDS.eva, 'entrada', [{ cantidad: '5', lote: 'A' }], {
      motivo: 'Sobrante del conteo',
    });
    // Sin vencimiento, el lote A conserva el suyo.
    expect(ajuste.lineas[0]).toMatchObject({
      vencimiento: '2027-06-30',
      costoUnitario: '22.4000',
      costoTotal: '112.00',
    });
    expect(await stock(IDS.kilos)).toMatchObject({ cantidad: '30', promedio: '22.4000' });
    expect((await kardex(IDS.kilos)).at(-1)?.tipo).toBe('ajuste_entrada');
  });

  it('pide el costo si el producto todavía no tiene costo promedio', async () => {
    const { estado, cuerpo } = await ajustar(
      IDS.ada,
      cuerpoAjuste('inventario_inicial', [{ cantidad: '10', lote: 'A' }]),
    );
    expect(estado).toBe(400);
    expect(mensaje(cuerpo)).toBe(
      'Línea 1: escribe el costo de P-00001, que todavía no tiene costo promedio',
    );
    expect(await stock(IDS.kilos)).toEqual({ cantidad: null, promedio: null, lotes: {} });
  });

  it('un lote ya registrado debe traer el mismo vencimiento', async () => {
    await lotesAyB();
    const { estado, cuerpo } = await ajustar(
      IDS.ada,
      cuerpoAjuste('entrada', [{ cantidad: '1', lote: 'A', vencimiento: '2027-01-31' }]),
    );
    expect(estado).toBe(400);
    expect(mensaje(cuerpo)).toBe(
      'Línea 1: el lote A de P-00001 ya existe con vencimiento 30/06/2027',
    );
  });
});

describe('Salidas por lote (ejemplos aprobados 2 y 3)', () => {
  it('lista los lotes con stock por orden de ingreso, y la propuesta saca A 10 y B 2', async () => {
    await lotesAyB();
    const { estado, cuerpo } = await pedir(
      `/ajustes/lotes?almacenId=${IDS.almacen}&productoId=${IDS.kilos}`,
      { usuario: IDS.alma },
    );
    expect(estado).toBe(200);
    const respuesta = respuestaLotesDisponiblesSchema.parse(cuerpo);
    expect(respuesta.unidad).toBe('kg');
    expect(respuesta.lotes.map((l) => [l.lote, l.cantidad, l.vencimiento])).toEqual([
      ['A', '10', '2027-06-30'],
      ['B', '15', '2027-03-31'],
    ]);
    expect(proponerLotes(respuesta.lotes, '12', '2026-12-23').lineas).toEqual([
      { lote: 'A', cantidad: '10' },
      { lote: 'B', cantidad: '2' },
    ]);
    // La persona puede cambiar la propuesta: saca todo de B.
    await ajustarOk(IDS.alma, 'salida', [{ cantidad: '12', lote: 'B' }]);
    expect((await stock(IDS.kilos)).lotes).toEqual({ A: '10', B: '3' });
  });

  it('con 13 kg en B, sacar 14 kg falla: "Solo hay 13 kg del lote B"', async () => {
    await lotesAyB();
    await ajustarOk(IDS.ada, 'salida', [{ cantidad: '2', lote: 'B' }]);
    const { estado, cuerpo } = await ajustar(
      IDS.ada,
      cuerpoAjuste('salida', [{ cantidad: '14', lote: 'B' }]),
    );
    expect(estado).toBe(409);
    expect(mensaje(cuerpo)).toBe(
      'Línea 1: solo hay 13 kg del lote B de P-00001 en Almacén principal',
    );
    // También cuenta lo que sacan otras líneas del mismo ajuste.
    const dosLineas = await ajustar(
      IDS.ada,
      cuerpoAjuste('merma', [
        { cantidad: '8', lote: 'B' },
        { cantidad: '8', lote: 'B' },
      ]),
    );
    expect(dosLineas.estado).toBe(409);
    expect(mensaje(dosLineas.cuerpo)).toBe(
      'Línea 2: solo hay 5 kg del lote B de P-00001 en Almacén principal',
    );
    expect((await stock(IDS.kilos)).lotes).toEqual({ A: '10', B: '13' });
  });

  it('dos salidas de 8 kg a la vez con 13 kg: solo pasa una', async () => {
    await lotesAyB();
    await ajustarOk(IDS.ada, 'salida', [{ cantidad: '2', lote: 'B' }]);
    const respuestas = await Promise.all([
      ajustar(IDS.ada, cuerpoAjuste('salida', [{ cantidad: '8', lote: 'B' }])),
      ajustar(IDS.eva, cuerpoAjuste('merma', [{ cantidad: '8', lote: 'B' }])),
    ]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect(await stock(IDS.kilos)).toMatchObject({ cantidad: '15', lotes: { A: '10', B: '5' } });
    const movimientos = await kardex(IDS.kilos);
    expect(movimientos).toHaveLength(4);
    expect(movimientos.at(-1)?.saldoLote).toBe('5');
  });

  it('un lote vencido sale por ajuste (merma) y la lista lo muestra', async () => {
    await ajustarOk(IDS.ada, 'inventario_inicial', [
      { cantidad: '3', lote: 'V', vencimiento: '2020-01-31', costoUnitario: '10' },
    ]);
    const lotes = await pedir(`/ajustes/lotes?almacenId=${IDS.almacen}&productoId=${IDS.kilos}`, {
      usuario: IDS.ada,
    });
    expect(respuestaLotesDisponiblesSchema.parse(lotes.cuerpo).lotes[0]).toMatchObject({
      lote: 'V',
      vencimiento: '2020-01-31',
    });
    const merma = await ajustarOk(IDS.ada, 'merma', [{ cantidad: '3', lote: 'V' }], {
      motivo: 'Lote vencido',
    });
    expect(merma.costoTotal).toBe('30.00');
    expect(await stock(IDS.kilos)).toEqual({
      cantidad: '0',
      promedio: '10.0000',
      lotes: { V: '0' },
    });
    expect((await kardex(IDS.kilos)).at(-1)).toMatchObject({ tipo: 'merma', cantidad: '-3' });
    // Sin stock, el lote ya no aparece.
    const despues = await pedir(`/ajustes/lotes?almacenId=${IDS.almacen}&productoId=${IDS.kilos}`, {
      usuario: IDS.ada,
    });
    expect(respuestaLotesDisponiblesSchema.parse(despues.cuerpo).lotes).toEqual([]);
  });

  it('rechaza un lote que no existe', async () => {
    await lotesAyB();
    const { estado, cuerpo } = await ajustar(
      IDS.ada,
      cuerpoAjuste('salida', [{ cantidad: '1', lote: 'Z' }]),
    );
    expect(estado).toBe(400);
    expect(mensaje(cuerpo)).toBe('Línea 1: P-00001 no tiene el lote Z');
  });
});

describe('Reglas del ajuste', () => {
  it('repetir el mismo envío (aun a la vez) no duplica el ajuste', async () => {
    const cuerpo = cuerpoAjuste('inventario_inicial', [
      { cantidad: '10', lote: 'A', costoUnitario: '20' },
    ]);
    const [uno, dos] = await Promise.all([ajustar(IDS.ada, cuerpo), ajustar(IDS.ada, cuerpo)]);
    expect([uno.estado, dos.estado]).toEqual([201, 201]);
    expect(ajusteSchema.parse(uno.cuerpo).id).toBe(ajusteSchema.parse(dos.cuerpo).id);
    const otraVez = await ajustar(IDS.ada, cuerpo);
    expect(ajusteSchema.parse(otraVez.cuerpo).id).toBe(ajusteSchema.parse(uno.cuerpo).id);
    expect(await stock(IDS.kilos)).toMatchObject({ cantidad: '10' });
    expect(await kardex(IDS.kilos)).toHaveLength(1);
  });

  it('las unidades van enteras y el almacén debe estar activo', async () => {
    const decimales = await ajustar(
      IDS.ada,
      cuerpoAjuste('inventario_inicial', [
        { productoId: IDS.unidades, cantidad: '1.5', lote: 'A', costoUnitario: '2' },
      ]),
    );
    expect(decimales.estado).toBe(400);
    expect(mensaje(decimales.cuerpo)).toBe('Línea 1: Las unidades van enteras');

    const cerrado = await ajustar(
      IDS.ada,
      cuerpoAjuste('inventario_inicial', [{ cantidad: '1', lote: 'A', costoUnitario: '2' }], {
        almacenId: IDS.inactivo,
      }),
    );
    expect(cerrado.estado).toBe(400);
    expect(mensaje(cerrado.cuerpo)).toBe(
      'El almacén Almacén cerrado está desactivado: actívalo para ajustar su stock',
    );
  });

  it('lista con búsqueda y filtros', async () => {
    await lotesAyB();
    await ajustarOk(IDS.ada, 'merma', [{ cantidad: '1', lote: 'A' }], { motivo: 'Envase roto' });
    const todos = respuestaAjustesSchema.parse(
      (await pedir('/ajustes', { usuario: IDS.ada })).cuerpo,
    );
    expect(todos.total).toBe(3);
    expect(todos.elementos[0]).toMatchObject({
      numero: 'AJ-00000003',
      tipo: 'merma',
      motivo: 'Envase roto',
      productos: 1,
      costoTotal: '22.40',
    });
    const mermas = respuestaAjustesSchema.parse(
      (await pedir('/ajustes?tipo=merma', { usuario: IDS.ada })).cuerpo,
    );
    expect(mermas.elementos.map((a) => a.numero)).toEqual(['AJ-00000003']);
    const porNumero = respuestaAjustesSchema.parse(
      (await pedir('/ajustes?busqueda=AJ-2', { usuario: IDS.ada })).cuerpo,
    );
    expect(porNumero.elementos.map((a) => a.numero)).toEqual(['AJ-00000002']);
    const porMotivo = respuestaAjustesSchema.parse(
      (await pedir('/ajustes?busqueda=envase', { usuario: IDS.ada })).cuerpo,
    );
    expect(porMotivo.total).toBe(1);
  });

  it('deja el ajuste en la auditoría', async () => {
    await ajustarOk(IDS.ada, 'inventario_inicial', [
      { cantidad: '10', lote: 'A', costoUnitario: '20' },
    ]);
    const registros = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidad: 'ajuste' },
      select: { accion: true, usuarioId: true, valorNuevo: true },
    });
    expect(registros).toEqual([
      {
        accion: 'registrar_ajuste',
        usuarioId: IDS.ada,
        valorNuevo: {
          numero: 'AJ-00000001',
          tipo: 'Inventario inicial',
          almacen: 'Almacén principal',
          motivo: 'Conteo físico',
          lineas: 'P-00001 Base ficticia: +10 kg, lote A',
          costoTotal: 'S/ 200.00',
        },
      },
    ]);
  });
});

describe('Permisos', () => {
  it('Almacén ajusta sin ver ni escribir costos', async () => {
    await lotesAyB();
    const conCosto = await ajustar(
      IDS.alma,
      cuerpoAjuste('entrada', [{ cantidad: '1', lote: 'A', costoUnitario: '30' }]),
    );
    expect(conCosto.estado).toBe(403);
    expect(mensaje(conCosto.cuerpo)).toBe('No tienes permiso para registrar costos');

    const entrada = await ajustarOk(IDS.alma, 'entrada', [{ cantidad: '1', lote: 'A' }]);
    expect(entrada.costoTotal).toBeNull();
    expect(entrada.lineas[0]).toMatchObject({ costoUnitario: null, costoTotal: null });
    const visto = await pedir(`/ajustes/${entrada.id}`, { usuario: IDS.alma });
    expect(ajusteSchema.parse(visto.cuerpo).costoTotal).toBeNull();
    const lista = respuestaAjustesSchema.parse(
      (await pedir('/ajustes', { usuario: IDS.alma })).cuerpo,
    );
    expect(lista.elementos.every((a) => a.costoTotal === null)).toBe(true);
    // Entró al promedio.
    const deAda = await pedir(`/ajustes/${entrada.id}`, { usuario: IDS.ada });
    expect(ajusteSchema.parse(deAda.cuerpo).costoTotal).toBe('22.40');
  });

  it('Vendedor y Solo lectura ven los ajustes, pero no ajustan', async () => {
    const ajuste = await ajustarOk(IDS.eva, 'inventario_inicial', [
      { cantidad: '10', lote: 'A', costoUnitario: '20' },
    ]);
    for (const quien of [IDS.vito, IDS.lea]) {
      const lista = await pedir('/ajustes', { usuario: quien });
      expect(lista.estado).toBe(200);
      expect(respuestaAjustesSchema.parse(lista.cuerpo).elementos[0]?.costoTotal).toBeNull();
      expect((await pedir(`/ajustes/${ajuste.id}`, { usuario: quien })).estado).toBe(200);
      expect(
        await ajustar(quien, cuerpoAjuste('salida', [{ cantidad: '1', lote: 'A' }])),
      ).toMatchObject(SIN_PERMISO);
      expect(
        await pedir(`/ajustes/lotes?almacenId=${IDS.almacen}&productoId=${IDS.kilos}`, {
          usuario: quien,
        }),
      ).toMatchObject(SIN_PERMISO);
    }
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q no ve ni usa ajustes, almacenes, productos ni lotes de P', async () => {
    await lotesAyB();
    const ajuste = (
      await pedir('/ajustes', { usuario: IDS.ada }).then((r) =>
        respuestaAjustesSchema.parse(r.cuerpo),
      )
    ).elementos[0];
    expect(
      respuestaAjustesSchema.parse((await pedir('/ajustes', { usuario: IDS.zoe })).cuerpo).total,
    ).toBe(0);
    expect((await pedir(`/ajustes/${ajuste?.id ?? ''}`, { usuario: IDS.zoe })).estado).toBe(404);
    expect(
      (
        await pedir(`/ajustes/lotes?almacenId=${IDS.almacen}&productoId=${IDS.kilos}`, {
          usuario: IDS.zoe,
        })
      ).estado,
    ).toBe(404);
    // Con el almacén de P.
    const enAlmacenAjeno = await ajustar(
      IDS.zoe,
      cuerpoAjuste('salida', [{ productoId: IDS.productoQ, cantidad: '1', lote: 'A' }]),
    );
    expect(enAlmacenAjeno.estado).toBe(404);
    // Con el producto de P en su propio almacén.
    const productoAjeno = await ajustar(
      IDS.zoe,
      cuerpoAjuste('salida', [{ cantidad: '1', lote: 'A' }], { almacenId: IDS.almacenQ }),
    );
    expect(productoAjeno.estado).toBe(400);
    expect(mensaje(productoAjeno.cuerpo)).toBe('Línea 1: ese producto no existe en esta empresa');
    expect((await stock(IDS.kilos)).lotes).toEqual({ A: '10', B: '15' });
  });

  it('en la base (RLS): Q no lee ajustes de P, y un ajuste no se edita ni se borra', async () => {
    await lotesAyB();
    const bd = new BaseDatosService(urlApiPruebas);
    const enQ = { empresaId: IDS.empresaQ, usuarioId: IDS.zoe };
    const enP = { empresaId: IDS.empresaP, usuarioId: IDS.ada };
    try {
      const filas = await bd.enEmpresa(enQ, (tx) =>
        Promise.all([tx.ajuste.count(), tx.ajusteLinea.count(), tx.movimiento.count()]),
      );
      expect(filas).toEqual([0, 0, 0]);
      await expect(
        bd.enEmpresa(enP, (tx) => tx.ajuste.updateMany({ data: { motivo: 'Otro' } })),
      ).rejects.toThrow(/permission denied/);
      await expect(bd.enEmpresa(enP, (tx) => tx.ajusteLinea.deleteMany())).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
