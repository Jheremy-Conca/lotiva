// Transferencias entre almacenes (paso 4, tarea 4d), con PostgreSQL real. Mueven lotes de
// un almacén a otro sin cambiar el lote, su vencimiento ni el costo promedio (ejemplo
// aprobado 1). Stock nunca negativo, también con operaciones simultáneas (ejemplo 3), y
// aislamiento entre empresas (ejemplo 6). Transfieren Administrador, Encargado y Almacén;
// todos ven la lista.
import {
  respuestaTransferenciasSchema,
  transferenciaSchema,
  type Transferencia,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa P: Ada (Administradora), Alma (Almacén), Vito (Vendedor) y Lea (Solo lectura).
// Empresa Q: Zoe (Administradora).
const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('b01'),
  empresaQ: id('b02'),
  ada: id('b11'),
  alma: id('b13'),
  vito: id('b14'),
  lea: id('b15'),
  zoe: id('b16'),
  principal: id('b31'),
  secundario: id('b32'),
  cerrado: id('b33'),
  almacenQ: id('b34'),
  kilos: id('b41'),
  unidades: id('b43'),
  productoQ: id('b44'),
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
}

function cuerpoTransferencia(lineas: Linea[], extra: Record<string, unknown> = {}) {
  return {
    origenId: IDS.principal,
    destinoId: IDS.secundario,
    idSolicitud: randomUUID(),
    nota: 'Para la tienda',
    lineas: lineas.map((l) => ({
      productoId: l.productoId ?? IDS.kilos,
      cantidad: l.cantidad,
      lote: l.lote,
    })),
    ...extra,
  };
}

async function transferir(quien: string, cuerpo: object) {
  return pedir('/transferencias', { usuario: quien, metodo: 'POST', cuerpo });
}

async function transferirOk(
  quien: string,
  lineas: Linea[],
  extra: Record<string, unknown> = {},
): Promise<Transferencia> {
  const { estado, cuerpo } = await transferir(quien, cuerpoTransferencia(lineas, extra));
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return transferenciaSchema.parse(cuerpo);
}

async function ajustarOk(lineas: object[], almacenId: string = IDS.principal): Promise<void> {
  const { estado, cuerpo } = await pedir('/ajustes', {
    usuario: IDS.ada,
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

/** En el almacén principal: lote A (10 kg a S/ 20) y lote B (15 kg a S/ 24, vence mar-2027). */
async function lotesAyB(): Promise<void> {
  await ajustarOk([
    {
      productoId: IDS.kilos,
      cantidad: '10',
      lote: 'A',
      vencimiento: '2027-06-30',
      costoUnitario: '20',
    },
    {
      productoId: IDS.kilos,
      cantidad: '15',
      lote: 'B',
      vencimiento: '2027-03-31',
      costoUnitario: '24',
    },
  ]);
}

const texto = (valor: { toFixed(): string }) => valor.toFixed();

/** Stock del producto, costo promedio y stock de cada lote por almacén. */
async function stock(productoId: string = IDS.kilos) {
  const costo = await admin.costoProducto.findUnique({
    where: { empresaId_productoId: { empresaId: IDS.empresaP, productoId } },
  });
  const existencias = await admin.existencia.findMany({
    where: { productoId },
    select: { cantidad: true, almacenId: true, lote: { select: { codigo: true } } },
  });
  const nombre = (almacenId: string) => (almacenId === IDS.principal ? 'principal' : 'secundario');
  return {
    cantidad: costo ? texto(costo.cantidad) : null,
    promedio: costo ? costo.costoPromedio.toFixed(4) : null,
    lotes: Object.fromEntries(
      existencias
        .map((e) => [`${nombre(e.almacenId)} ${e.lote.codigo}`, texto(e.cantidad)] as const)
        .sort(([a], [b]) => a.localeCompare(b)),
    ),
  };
}

async function movimientosDeTransferencias() {
  const movimientos = await admin.movimiento.findMany({
    where: { productoId: IDS.kilos, transferenciaId: { not: null } },
    orderBy: { secuencia: 'asc' },
    select: {
      tipo: true,
      almacenId: true,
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
    almacen: m.almacenId === IDS.principal ? 'principal' : 'secundario',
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

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999996031',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999996032',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.transf@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.alma, correo: 'alma.transf@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.transf@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.transf@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.transf@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.ada, rolId: rolesP.administrador },
      { empresaId: IDS.empresaP, usuarioId: IDS.alma, rolId: rolesP.almacen },
      { empresaId: IDS.empresaP, usuarioId: IDS.vito, rolId: rolesP.vendedor },
      { empresaId: IDS.empresaP, usuarioId: IDS.lea, rolId: rolesP.solo_lectura },
      { empresaId: IDS.empresaQ, usuarioId: IDS.zoe, rolId: rolesQ.administrador },
    ],
  });
  await admin.almacen.createMany({
    data: [
      { id: IDS.principal, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
      { id: IDS.secundario, empresaId: IDS.empresaP, nombre: 'Tienda' },
      { id: IDS.cerrado, empresaId: IDS.empresaP, nombre: 'Almacén cerrado', activo: false },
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
  // Cada prueba empieza sin documentos, stock ni numeración.
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.transferenciaLinea.deleteMany({ where: { empresaId } });
  await admin.transferencia.deleteMany({ where: { empresaId } });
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

describe('Mover un lote de un almacén a otro', () => {
  it('8 kg del lote B pasan a la tienda con su vencimiento, sin cambiar el costo promedio', async () => {
    await lotesAyB();
    const transferencia = await transferirOk(IDS.ada, [{ cantidad: '8', lote: 'b' }]);
    expect(transferencia).toMatchObject({
      numero: 'TR-00000001',
      origen: { id: IDS.principal, nombre: 'Almacén principal' },
      destino: { id: IDS.secundario, nombre: 'Tienda' },
      nota: 'Para la tienda',
      creadoPor: { id: IDS.ada, nombre: 'Ada Prueba' },
      lineas: [
        {
          codigo: 'P-00001',
          descripcion: 'Base ficticia',
          unidad: 'kg',
          cantidad: '8',
          lote: 'B',
          vencimiento: '2027-03-31',
        },
      ],
    });
    // (10 × 20 + 15 × 24) / 25 = S/ 22.40, antes y después.
    expect(await stock()).toEqual({
      cantidad: '25',
      promedio: '22.4000',
      lotes: { 'principal A': '10', 'principal B': '7', 'secundario B': '8' },
    });
    const comun = {
      lote: 'B',
      costoUnitario: '22.4000',
      costoPromedio: '22.4000',
      motivo: 'Para la tienda',
    };
    expect(await movimientosDeTransferencias()).toEqual([
      {
        ...comun,
        tipo: 'transferencia_salida',
        almacen: 'principal',
        cantidad: '-8',
        costoTotal: '-179.20',
        saldoLote: '7',
        saldoProducto: '17',
      },
      {
        ...comun,
        tipo: 'transferencia_entrada',
        almacen: 'secundario',
        cantidad: '8',
        costoTotal: '179.20',
        saldoLote: '8',
        saldoProducto: '25',
      },
    ]);
  });

  it('la nota es opcional y un lote vencido también se puede mover', async () => {
    await ajustarOk([
      {
        productoId: IDS.kilos,
        cantidad: '4',
        lote: 'V',
        vencimiento: '2020-01-31',
        costoUnitario: '10',
      },
    ]);
    const transferencia = await transferirOk(IDS.ada, [{ cantidad: '4', lote: 'V' }], { nota: '' });
    expect(transferencia.nota).toBeNull();
    expect((await stock()).lotes).toEqual({ 'principal V': '0', 'secundario V': '4' });
  });
});

describe('Stock nunca negativo (ejemplo aprobado 3)', () => {
  it('no mueve más de lo que hay en el lote, sumando las líneas, y no cambia nada', async () => {
    await lotesAyB();
    const mucho = await transferir(IDS.ada, cuerpoTransferencia([{ cantidad: '16', lote: 'B' }]));
    expect(mucho.estado).toBe(409);
    expect(mensaje(mucho.cuerpo)).toBe(
      'Línea 1: solo hay 15 kg del lote B de P-00001 en Almacén principal',
    );
    const dosLineas = await transferir(
      IDS.ada,
      cuerpoTransferencia([
        { cantidad: '10', lote: 'B' },
        { cantidad: '10', lote: 'B' },
      ]),
    );
    expect(dosLineas.estado).toBe(409);
    expect(mensaje(dosLineas.cuerpo)).toBe(
      'Línea 2: solo hay 5 kg del lote B de P-00001 en Almacén principal',
    );
    expect((await stock()).lotes).toEqual({ 'principal A': '10', 'principal B': '15' });
    expect(await admin.transferencia.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
  });

  it('dos transferencias de 8 kg a la vez con 15 kg: solo pasa una', async () => {
    await lotesAyB();
    const respuestas = await Promise.all([
      transferir(IDS.ada, cuerpoTransferencia([{ cantidad: '8', lote: 'B' }])),
      transferir(IDS.alma, cuerpoTransferencia([{ cantidad: '8', lote: 'B' }])),
    ]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect((await stock()).lotes).toEqual({
      'principal A': '10',
      'principal B': '7',
      'secundario B': '8',
    });
  });

  it('transferencias a la vez en sentidos contrarios pasan todas, sin trabarse', async () => {
    await lotesAyB();
    await transferirOk(IDS.ada, [
      { cantidad: '8', lote: 'B' },
      { cantidad: '3', lote: 'A' },
    ]);
    // Cada sentido nombra los lotes en otro orden: la API los bloquea siempre en el mismo.
    const respuestas = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        i % 2
          ? transferir(
              IDS.ada,
              cuerpoTransferencia([
                { cantidad: '1', lote: 'B' },
                { cantidad: '1', lote: 'A' },
              ]),
            )
          : transferir(
              IDS.alma,
              cuerpoTransferencia(
                [
                  { cantidad: '1', lote: 'A' },
                  { cantidad: '1', lote: 'B' },
                ],
                { origenId: IDS.secundario, destinoId: IDS.principal },
              ),
            ),
      ),
    );
    expect(respuestas.map((r) => r.estado)).toEqual([201, 201, 201, 201, 201, 201]);
    expect(await stock()).toEqual({
      cantidad: '25',
      promedio: '22.4000',
      lotes: {
        'principal A': '7',
        'principal B': '7',
        'secundario A': '3',
        'secundario B': '8',
      },
    });
  });
});

describe('Reglas de la transferencia', () => {
  it('pide dos almacenes distintos y activos, un lote que exista y unidades enteras', async () => {
    await lotesAyB();
    const casos: [Record<string, unknown>, Linea[], number, string][] = [
      [
        { destinoId: IDS.principal },
        [{ cantidad: '1', lote: 'A' }],
        400,
        'El destino debe ser otro almacén',
      ],
      [
        { destinoId: IDS.cerrado },
        [{ cantidad: '1', lote: 'A' }],
        400,
        'El almacén Almacén cerrado está desactivado: actívalo para transferir',
      ],
      [
        { origenId: IDS.cerrado },
        [{ cantidad: '1', lote: 'A' }],
        400,
        'El almacén Almacén cerrado está desactivado: actívalo para transferir',
      ],
      [{}, [{ cantidad: '1', lote: 'Z' }], 400, 'Línea 1: P-00001 no tiene el lote Z'],
      [
        {},
        [{ productoId: IDS.unidades, cantidad: '1.5', lote: 'A' }],
        400,
        'Línea 1: Las unidades van enteras',
      ],
    ];
    for (const [extra, lineas, estado, texto] of casos) {
      const respuesta = await transferir(IDS.ada, cuerpoTransferencia(lineas, extra));
      expect(respuesta.estado, texto).toBe(estado);
      expect(String(mensaje(respuesta.cuerpo))).toContain(texto);
    }
    expect(await admin.transferencia.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
  });

  it('repetir el mismo envío (aun a la vez) no la duplica', async () => {
    await lotesAyB();
    const cuerpo = cuerpoTransferencia([{ cantidad: '2', lote: 'A' }]);
    const respuestas = await Promise.all([
      transferir(IDS.ada, cuerpo),
      transferir(IDS.ada, cuerpo),
      transferir(IDS.ada, cuerpo),
    ]);
    expect(respuestas.map((r) => r.estado)).toEqual([201, 201, 201]);
    const ids = new Set(respuestas.map((r) => transferenciaSchema.parse(r.cuerpo).id));
    expect(ids.size).toBe(1);
    expect((await stock()).lotes).toMatchObject({ 'principal A': '8', 'secundario A': '2' });
    expect(await movimientosDeTransferencias()).toHaveLength(2);
  });

  it('lista con búsqueda por número o nota y filtro por almacén', async () => {
    await lotesAyB();
    await transferirOk(IDS.ada, [{ cantidad: '1', lote: 'A' }], { nota: 'Pedido de la tienda' });
    await transferirOk(IDS.ada, [{ cantidad: '1', lote: 'A' }], {
      origenId: IDS.secundario,
      destinoId: IDS.principal,
      nota: 'Devolución',
    });
    const lista = async (consulta: string) =>
      respuestaTransferenciasSchema.parse(
        (await pedir(`/transferencias${consulta}`, { usuario: IDS.ada })).cuerpo,
      );
    const todas = await lista('');
    expect(todas.total).toBe(2);
    expect(todas.elementos.map((t) => t.numero)).toEqual(['TR-00000002', 'TR-00000001']);
    expect(todas.elementos[0]).toMatchObject({
      origen: { nombre: 'Tienda' },
      destino: { nombre: 'Almacén principal' },
      productos: 1,
    });
    expect((await lista('?busqueda=tr-1')).elementos.map((t) => t.numero)).toEqual(['TR-00000001']);
    expect((await lista('?busqueda=devol')).elementos.map((t) => t.numero)).toEqual([
      'TR-00000002',
    ]);
    expect((await lista(`?almacenId=${IDS.secundario}`)).total).toBe(2);
    expect((await lista(`?almacenId=${IDS.cerrado}`)).total).toBe(0);
  });

  it('deja la transferencia en la auditoría', async () => {
    await lotesAyB();
    await transferirOk(IDS.ada, [{ cantidad: '8', lote: 'B' }]);
    const registros = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidad: 'transferencia' },
      select: { accion: true, usuarioId: true, valorNuevo: true },
    });
    expect(registros).toEqual([
      {
        accion: 'registrar_transferencia',
        usuarioId: IDS.ada,
        valorNuevo: {
          numero: 'TR-00000001',
          origen: 'Almacén principal',
          destino: 'Tienda',
          nota: 'Para la tienda',
          lineas: 'P-00001 Base ficticia: 8 kg, lote B (vence 31/03/2027)',
        },
      },
    ]);
  });
});

describe('Permisos', () => {
  it('Almacén transfiere; Vendedor y Solo lectura ven, pero no transfieren', async () => {
    await lotesAyB();
    const transferencia = await transferirOk(IDS.alma, [{ cantidad: '1', lote: 'A' }]);
    for (const quien of [IDS.vito, IDS.lea]) {
      expect((await pedir('/transferencias', { usuario: quien })).estado).toBe(200);
      expect((await pedir(`/transferencias/${transferencia.id}`, { usuario: quien })).estado).toBe(
        200,
      );
      expect(
        await transferir(quien, cuerpoTransferencia([{ cantidad: '1', lote: 'A' }])),
      ).toMatchObject(SIN_PERMISO);
    }
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q no ve las transferencias de P ni usa sus almacenes o productos', async () => {
    await lotesAyB();
    const transferencia = await transferirOk(IDS.ada, [{ cantidad: '1', lote: 'A' }]);
    expect(
      respuestaTransferenciasSchema.parse(
        (await pedir('/transferencias', { usuario: IDS.zoe })).cuerpo,
      ).total,
    ).toBe(0);
    expect((await pedir(`/transferencias/${transferencia.id}`, { usuario: IDS.zoe })).estado).toBe(
      404,
    );
    // Desde el almacén de P hacia el suyo.
    const almacenAjeno = await transferir(
      IDS.zoe,
      cuerpoTransferencia([{ productoId: IDS.productoQ, cantidad: '1', lote: 'A' }], {
        destinoId: IDS.almacenQ,
      }),
    );
    expect(almacenAjeno.estado).toBe(404);
    // Hacia el almacén de P desde el suyo.
    const destinoAjeno = await transferir(
      IDS.zoe,
      cuerpoTransferencia([{ productoId: IDS.productoQ, cantidad: '1', lote: 'A' }], {
        origenId: IDS.almacenQ,
      }),
    );
    expect(destinoAjeno.estado).toBe(404);
    expect((await stock()).lotes).toEqual({
      'principal A': '9',
      'principal B': '15',
      'secundario A': '1',
    });
  });

  it('en la base (RLS): Q no lee transferencias de P, y una transferencia no se edita ni se borra', async () => {
    await lotesAyB();
    await transferirOk(IDS.ada, [{ cantidad: '1', lote: 'A' }]);
    const bd = new BaseDatosService(urlApiPruebas);
    const enQ = { empresaId: IDS.empresaQ, usuarioId: IDS.zoe };
    const enP = { empresaId: IDS.empresaP, usuarioId: IDS.ada };
    try {
      const filas = await bd.enEmpresa(enQ, (tx) =>
        Promise.all([tx.transferencia.count(), tx.transferenciaLinea.count()]),
      );
      expect(filas).toEqual([0, 0]);
      await expect(
        bd.enEmpresa(enP, (tx) => tx.transferencia.updateMany({ data: { nota: 'Otra' } })),
      ).rejects.toThrow(/permission denied/);
      await expect(bd.enEmpresa(enP, (tx) => tx.transferenciaLinea.deleteMany())).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
