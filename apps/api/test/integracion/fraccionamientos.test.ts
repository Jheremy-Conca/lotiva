// Fraccionamiento (paso 4, tarea 4e), con PostgreSQL real. Ejemplo aprobado 5: del lote C
// (saco de 25 kg) se arman 24 bolsas de 1 kg con 0.8 kg de merma; el lote queda con 24.2 kg
// (24 en bolsas y 0.2 a granel) y la merma sale al costo promedio y queda en el kardex.
// También: stock con operaciones simultáneas (ejemplo 3), permisos y aislamiento (ejemplo 6).
import {
  fraccionamientoSchema,
  respuestaFraccionamientosSchema,
  type Fraccionamiento,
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
  empresaP: id('c01'),
  empresaQ: id('c02'),
  ada: id('c11'),
  alma: id('c13'),
  vito: id('c14'),
  lea: id('c15'),
  zoe: id('c16'),
  almacen: id('c31'),
  cerrado: id('c33'),
  almacenQ: id('c34'),
  kilos: id('c41'),
  unidades: id('c43'),
  productoQ: id('c44'),
  bolsa1kg: id('c51'),
  bolsa500g: id('c52'),
  caja: id('c53'),
  bolsaQ: id('c54'),
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const mensaje = (cuerpo: unknown) => (cuerpo as { message?: unknown }).message;

function cuerpoFraccionamiento(extra: Record<string, unknown> = {}) {
  return {
    almacenId: IDS.almacen,
    productoId: IDS.kilos,
    lote: 'C',
    presentacionId: IDS.bolsa1kg,
    envases: '24',
    merma: '0.8',
    idSolicitud: randomUUID(),
    nota: '',
    ...extra,
  };
}

async function fraccionar(quien: string, cuerpo: object) {
  return pedir('/fraccionamientos', { usuario: quien, metodo: 'POST', cuerpo });
}

async function fraccionarOk(
  quien: string,
  extra: Record<string, unknown> = {},
): Promise<Fraccionamiento> {
  const { estado, cuerpo } = await fraccionar(quien, cuerpoFraccionamiento(extra));
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return fraccionamientoSchema.parse(cuerpo);
}

/** Inventario inicial en el almacén: lote C (saco de 25 kg a S/ 20, vence jun-2027) y más. */
async function inventario(lineas: object[] = [loteC]): Promise<void> {
  const { estado, cuerpo } = await pedir('/ajustes', {
    usuario: IDS.ada,
    metodo: 'POST',
    cuerpo: {
      tipo: 'inventario_inicial',
      almacenId: IDS.almacen,
      idSolicitud: randomUUID(),
      motivo: 'Conteo físico',
      lineas,
    },
  });
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
}
const loteC = {
  productoId: IDS.kilos,
  cantidad: '25',
  lote: 'C',
  vencimiento: '2027-06-30',
  costoUnitario: '20',
};

const texto = (valor: { toFixed(): string }) => valor.toFixed();

async function stock() {
  const costo = await admin.costoProducto.findUnique({
    where: { empresaId_productoId: { empresaId: IDS.empresaP, productoId: IDS.kilos } },
  });
  const existencias = await admin.existencia.findMany({
    where: { productoId: IDS.kilos },
    select: { cantidad: true, lote: { select: { codigo: true } } },
  });
  return {
    cantidad: costo ? texto(costo.cantidad) : null,
    promedio: costo ? costo.costoPromedio.toFixed(4) : null,
    lotes: Object.fromEntries(existencias.map((e) => [e.lote.codigo, texto(e.cantidad)])),
  };
}

async function mermas() {
  const movimientos = await admin.movimiento.findMany({
    where: { productoId: IDS.kilos, tipo: 'fraccionamiento_merma' },
    orderBy: { secuencia: 'asc' },
    select: {
      cantidad: true,
      costoUnitario: true,
      costoTotal: true,
      saldoLote: true,
      saldoProducto: true,
      costoPromedio: true,
      motivo: true,
      fraccionamientoId: true,
      lote: { select: { codigo: true } },
    },
  });
  return movimientos.map((m) => ({
    lote: m.lote.codigo,
    cantidad: texto(m.cantidad),
    costoUnitario: m.costoUnitario.toFixed(4),
    costoTotal: m.costoTotal.toFixed(2),
    saldoLote: texto(m.saldoLote),
    saldoProducto: texto(m.saldoProducto),
    costoPromedio: m.costoPromedio.toFixed(4),
    motivo: m.motivo,
    fraccionamientoId: m.fraccionamientoId,
  }));
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999996041',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999996042',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.fracc@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.alma, correo: 'alma.fracc@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.fracc@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.fracc@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.fracc@ejemplo.test', nombre: 'Zoe Prueba' },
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
      { id: IDS.almacen, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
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
  await admin.presentacion.createMany({
    data: [
      {
        id: IDS.bolsa1kg,
        empresaId: IDS.empresaP,
        productoId: IDS.kilos,
        orden: 0,
        nombre: 'Bolsa 1 kg',
        cantidad: '1',
        unidad: 'kg',
      },
      {
        id: IDS.bolsa500g,
        empresaId: IDS.empresaP,
        productoId: IDS.kilos,
        orden: 1,
        nombre: 'Bolsa 500 g',
        cantidad: '500',
        unidad: 'g',
      },
      {
        id: IDS.caja,
        empresaId: IDS.empresaP,
        productoId: IDS.unidades,
        orden: 0,
        nombre: 'Caja x 12',
        cantidad: '12',
        unidad: 'unidad',
      },
      {
        id: IDS.bolsaQ,
        empresaId: IDS.empresaQ,
        productoId: IDS.productoQ,
        orden: 0,
        nombre: 'Bolsa 1 kg',
        cantidad: '1',
        unidad: 'kg',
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
  await admin.fraccionamiento.deleteMany({ where: { empresaId } });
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

describe('Fraccionar un lote (ejemplo aprobado 5)', () => {
  it('saco de 25 kg: 24 bolsas de 1 kg y 0.8 kg de merma dejan el lote C con 24.2 kg', async () => {
    await inventario();
    const fraccionamiento = await fraccionarOk(IDS.ada, { lote: 'c', nota: 'Pedido de bolsas' });
    expect(fraccionamiento).toMatchObject({
      numero: 'FR-00000001',
      almacen: { id: IDS.almacen, nombre: 'Almacén principal' },
      producto: { id: IDS.kilos, codigo: 'P-00001', descripcion: 'Base ficticia', unidad: 'kg' },
      lote: 'C',
      vencimiento: '2027-06-30',
      presentacion: 'Bolsa 1 kg',
      envases: 24,
      contenido: '1',
      enEnvases: '24',
      merma: '0.8',
      stockAntes: '25',
      stockDespues: '24.2',
      costoMerma: '16.00',
      nota: 'Pedido de bolsas',
      creadoPor: { id: IDS.ada, nombre: 'Ada Prueba' },
    });
    // El stock sigue en el mismo lote y en kg; el costo promedio no cambia.
    expect(await stock()).toEqual({ cantidad: '24.2', promedio: '20.0000', lotes: { C: '24.2' } });
    expect(await mermas()).toEqual([
      {
        lote: 'C',
        cantidad: '-0.8',
        costoUnitario: '20.0000',
        costoTotal: '-16.00',
        saldoLote: '24.2',
        saldoProducto: '24.2',
        costoPromedio: '20.0000',
        motivo: 'Fraccionamiento FR-00000001: 24 Bolsa 1 kg',
        fraccionamientoId: fraccionamiento.id,
      },
    ]);
  });

  it('convierte la presentación a la unidad del producto; sin merma no cambia el stock', async () => {
    await inventario();
    const fraccionamiento = await fraccionarOk(IDS.ada, {
      presentacionId: IDS.bolsa500g,
      envases: '10',
      merma: '',
    });
    expect(fraccionamiento).toMatchObject({
      contenido: '0.5',
      enEnvases: '5',
      merma: '0',
      stockAntes: '25',
      stockDespues: '25',
      costoMerma: '0.00',
    });
    expect(await stock()).toEqual({ cantidad: '25', promedio: '20.0000', lotes: { C: '25' } });
    expect(await mermas()).toEqual([]);
  });
});

describe('Stock nunca negativo (ejemplo aprobado 3)', () => {
  it('no arma más de lo que hay en el lote, contando la merma', async () => {
    await inventario();
    const respuesta = await fraccionar(
      IDS.ada,
      cuerpoFraccionamiento({ envases: '25', merma: '0.1' }),
    );
    expect(respuesta.estado).toBe(409);
    expect(mensaje(respuesta.cuerpo)).toBe(
      '25 envases de 1 kg y 0.1 kg de merma suman 25.1 kg, y el lote C de P-00001 tiene 25 kg en Almacén principal',
    );
    expect(await stock()).toEqual({ cantidad: '25', promedio: '20.0000', lotes: { C: '25' } });
    expect(await admin.fraccionamiento.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
  });

  it('dos fraccionamientos a la vez con 15 kg de merma cada uno sobre 25 kg: pasa uno', async () => {
    await inventario();
    const respuestas = await Promise.all([
      fraccionar(IDS.ada, cuerpoFraccionamiento({ envases: '1', merma: '15' })),
      fraccionar(IDS.alma, cuerpoFraccionamiento({ envases: '1', merma: '15' })),
    ]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect(await stock()).toMatchObject({ cantidad: '10', lotes: { C: '10' } });
    expect(await mermas()).toHaveLength(1);
  });
});

describe('Reglas del fraccionamiento', () => {
  it('rechaza lote vencido o inexistente, presentación ajena, almacén cerrado y unidades partidas', async () => {
    await inventario([
      loteC,
      {
        productoId: IDS.kilos,
        cantidad: '5',
        lote: 'V',
        vencimiento: '2020-01-31',
        costoUnitario: '20',
      },
      { productoId: IDS.unidades, cantidad: '100', lote: 'F', costoUnitario: '2' },
    ]);
    const casos: [Record<string, unknown>, number, string][] = [
      [
        { lote: 'V', envases: '1', merma: '0' },
        400,
        'El lote V venció el 31/01/2020: no se fracciona',
      ],
      [{ lote: 'Z' }, 400, 'P-00001 no tiene el lote Z'],
      [{ presentacionId: IDS.caja }, 400, 'Esa presentación no es de P-00001'],
      [
        { almacenId: IDS.cerrado },
        400,
        'El almacén Almacén cerrado está desactivado: actívalo para fraccionar',
      ],
      [
        {
          productoId: IDS.unidades,
          lote: 'F',
          presentacionId: IDS.caja,
          envases: '2',
          merma: '0.5',
        },
        400,
        'Las unidades van enteras',
      ],
    ];
    for (const [extra, estado, texto] of casos) {
      const respuesta = await fraccionar(IDS.ada, cuerpoFraccionamiento(extra));
      expect(respuesta.estado, texto).toBe(estado);
      expect(String(mensaje(respuesta.cuerpo))).toContain(texto);
    }
    expect(await admin.fraccionamiento.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
    // Con unidades enteras, sí.
    const cajas = await fraccionarOk(IDS.ada, {
      productoId: IDS.unidades,
      lote: 'F',
      presentacionId: IDS.caja,
      envases: '8',
      merma: '1',
    });
    expect(cajas).toMatchObject({ enEnvases: '96', stockDespues: '99', costoMerma: '2.00' });
  });

  it('repetir el mismo envío (aun a la vez) no lo duplica', async () => {
    await inventario();
    const cuerpo = cuerpoFraccionamiento();
    const respuestas = await Promise.all([
      fraccionar(IDS.ada, cuerpo),
      fraccionar(IDS.ada, cuerpo),
      fraccionar(IDS.ada, cuerpo),
    ]);
    expect(respuestas.map((r) => r.estado)).toEqual([201, 201, 201]);
    expect(new Set(respuestas.map((r) => fraccionamientoSchema.parse(r.cuerpo).id)).size).toBe(1);
    expect(await stock()).toMatchObject({ lotes: { C: '24.2' } });
    expect(await mermas()).toHaveLength(1);
  });

  it('lista con búsqueda por número, producto o lote', async () => {
    await inventario([loteC, { ...loteC, lote: 'D', cantidad: '10' }]);
    await fraccionarOk(IDS.ada, { envases: '2', merma: '0' });
    await fraccionarOk(IDS.ada, { lote: 'D', envases: '3', merma: '0.2' });
    const lista = async (consulta: string) =>
      respuestaFraccionamientosSchema.parse(
        (await pedir(`/fraccionamientos${consulta}`, { usuario: IDS.ada })).cuerpo,
      );
    const todos = await lista('');
    expect(todos.elementos.map((f) => f.numero)).toEqual(['FR-00000002', 'FR-00000001']);
    expect(todos.elementos[0]).toMatchObject({
      producto: { codigo: 'P-00001' },
      lote: 'D',
      presentacion: 'Bolsa 1 kg',
      envases: 3,
      merma: '0.2',
    });
    expect((await lista('?busqueda=fr-1')).elementos.map((f) => f.numero)).toEqual(['FR-00000001']);
    expect((await lista('?busqueda=base')).total).toBe(2);
    expect((await lista('?busqueda=p-00001')).total).toBe(2);
    expect((await lista('?busqueda=d')).elementos.map((f) => f.numero)).toEqual(['FR-00000002']);
  });

  it('deja el fraccionamiento en la auditoría', async () => {
    await inventario();
    await fraccionarOk(IDS.ada);
    const registros = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidad: 'fraccionamiento' },
      select: { accion: true, usuarioId: true, valorNuevo: true },
    });
    expect(registros).toEqual([
      {
        accion: 'registrar_fraccionamiento',
        usuarioId: IDS.ada,
        valorNuevo: {
          numero: 'FR-00000001',
          almacen: 'Almacén principal',
          producto: 'P-00001 Base ficticia',
          lote: 'C (vence 30/06/2027)',
          envases: '24 Bolsa 1 kg = 24 kg',
          merma: '0.8 kg',
          stock: '25 kg → 24.2 kg',
          costoMerma: 'S/ 16.00',
          nota: null,
        },
      },
    ]);
  });
});

describe('Permisos', () => {
  it('Almacén fracciona sin ver costos; Vendedor y Solo lectura ven, pero no fraccionan', async () => {
    await inventario();
    const deAlma = await fraccionarOk(IDS.alma);
    expect(deAlma.costoMerma).toBeNull();
    const deAda = await pedir(`/fraccionamientos/${deAlma.id}`, { usuario: IDS.ada });
    expect(fraccionamientoSchema.parse(deAda.cuerpo).costoMerma).toBe('16.00');
    for (const quien of [IDS.vito, IDS.lea]) {
      expect((await pedir('/fraccionamientos', { usuario: quien })).estado).toBe(200);
      const visto = await pedir(`/fraccionamientos/${deAlma.id}`, { usuario: quien });
      expect(fraccionamientoSchema.parse(visto.cuerpo).costoMerma).toBeNull();
      expect(await fraccionar(quien, cuerpoFraccionamiento())).toMatchObject(SIN_PERMISO);
    }
  });
});

describe('Aislamiento entre empresas (ejemplo aprobado 6)', () => {
  it('Q no ve los fraccionamientos de P ni usa sus almacenes, productos o presentaciones', async () => {
    await inventario();
    const fraccionamiento = await fraccionarOk(IDS.ada);
    expect(
      respuestaFraccionamientosSchema.parse(
        (await pedir('/fraccionamientos', { usuario: IDS.zoe })).cuerpo,
      ).total,
    ).toBe(0);
    expect(
      (await pedir(`/fraccionamientos/${fraccionamiento.id}`, { usuario: IDS.zoe })).estado,
    ).toBe(404);
    const almacenAjeno = await fraccionar(
      IDS.zoe,
      cuerpoFraccionamiento({ productoId: IDS.productoQ, presentacionId: IDS.bolsaQ }),
    );
    expect(almacenAjeno.estado).toBe(404);
    const productoAjeno = await fraccionar(
      IDS.zoe,
      cuerpoFraccionamiento({ almacenId: IDS.almacenQ }),
    );
    expect(productoAjeno.estado).toBe(400);
    expect(mensaje(productoAjeno.cuerpo)).toBe('Ese producto no existe en esta empresa');
    const presentacionAjena = await fraccionar(
      IDS.zoe,
      cuerpoFraccionamiento({ almacenId: IDS.almacenQ, productoId: IDS.productoQ }),
    );
    expect(presentacionAjena.estado).toBe(400);
    expect(mensaje(presentacionAjena.cuerpo)).toBe('Esa presentación no es de P-00001');
    expect(await stock()).toMatchObject({ lotes: { C: '24.2' } });
  });

  it('en la base (RLS): Q no lee fraccionamientos de P, y no se editan ni se borran', async () => {
    await inventario();
    await fraccionarOk(IDS.ada);
    const bd = new BaseDatosService(urlApiPruebas);
    const enQ = { empresaId: IDS.empresaQ, usuarioId: IDS.zoe };
    const enP = { empresaId: IDS.empresaP, usuarioId: IDS.ada };
    try {
      expect(await bd.enEmpresa(enQ, (tx) => tx.fraccionamiento.count())).toBe(0);
      await expect(
        bd.enEmpresa(enP, (tx) => tx.fraccionamiento.updateMany({ data: { envases: 1 } })),
      ).rejects.toThrow(/permission denied/);
      await expect(bd.enEmpresa(enP, (tx) => tx.fraccionamiento.deleteMany())).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
