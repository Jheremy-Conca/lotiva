// Órdenes de compra (paso 4, tarea 4b), con PostgreSQL real. Permisos según el plan
// aprobado: las crean, emiten y anulan el Administrador y el Encargado.
import { ordenCompraSchema, respuestaOrdenesCompraSchema, type OrdenCompra } from '@lotiva/shared';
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
  empresaM: id('d01'),
  empresaN: id('d02'),
  ada: id('d11'),
  eva: id('d12'),
  alma: id('d13'),
  vito: id('d14'),
  lea: id('d15'),
  zoe: id('d16'),
  proveedor: id('d21'),
  proveedorInactivo: id('d22'),
  proveedorN: id('d23'),
  almacen: id('d31'),
  almacenInactivo: id('d32'),
  almacenN: id('d33'),
  gramos: id('d41'),
  unidades: id('d42'),
  productoN: id('d43'),
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

/** Ejemplo 4 aprobado: producto en g, se compran 2 kg a S/ 3,100 el kg. */
const ORDEN = {
  proveedorId: IDS.proveedor,
  almacenId: IDS.almacen,
  moneda: 'PEN',
  tipoCambio: '',
  fechaEntrega: '2027-01-15',
  condicionPago: 'Crédito 30 días',
  notas: '',
  lineas: [{ productoId: IDS.gramos, unidad: 'kg', cantidad: '2', precio: '3100' }],
};

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

async function crear(quien: string, datos: object = ORDEN) {
  return pedir('/ordenes-compra', { usuario: quien, metodo: 'POST', cuerpo: datos });
}

async function crearOk(quien: string, datos: object = ORDEN): Promise<OrdenCompra> {
  const { estado, cuerpo } = await crear(quien, datos);
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return ordenCompraSchema.parse(cuerpo);
}

async function accion(quien: string, orden: OrdenCompra, que: 'emitir' | 'anular', cuerpo: object) {
  return pedir(`/ordenes-compra/${orden.id}/${que}`, { usuario: quien, metodo: 'POST', cuerpo });
}

async function emitirOk(quien: string, orden: OrdenCompra): Promise<OrdenCompra> {
  const { estado, cuerpo } = await accion(quien, orden, 'emitir', {
    actualizadoEn: orden.actualizadoEn,
  });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return ordenCompraSchema.parse(cuerpo);
}

const mensaje = (cuerpo: unknown) => (cuerpo as { message?: unknown }).message;

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesM = await crearEmpresaConRoles(admin, {
    id: IDS.empresaM,
    ruc: '20999997011',
    razonSocial: 'Empresa Prueba M S.A.C.',
  });
  const rolesN = await crearEmpresaConRoles(admin, {
    id: IDS.empresaN,
    ruc: '20999997012',
    razonSocial: 'Empresa Prueba N S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.compras@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.eva, correo: 'eva.compras@ejemplo.test', nombre: 'Eva Prueba' },
      { id: IDS.alma, correo: 'alma.compras@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.compras@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.compras@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.compras@ejemplo.test', nombre: 'Zoe Prueba' },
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
        id: IDS.proveedorInactivo,
        empresaId: IDS.empresaM,
        tipoDocumento: 'extranjero',
        numeroDocumento: 'EXT-001',
        nombre: 'Proveedor Desactivado',
        activo: false,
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
      { id: IDS.almacenInactivo, empresaId: IDS.empresaM, nombre: 'Viejo', activo: false },
      { id: IDS.almacenN, empresaId: IDS.empresaN, nombre: 'Almacén principal' },
    ],
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.gramos,
        empresaId: IDS.empresaM,
        codigo: 'P-00001',
        nombre: 'Ácido ficticio',
        unidadBase: 'g',
      },
      {
        id: IDS.unidades,
        empresaId: IDS.empresaM,
        codigo: 'P-00002',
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
  // Cada prueba empieza sin órdenes ni numeración.
  const empresas = { in: [IDS.empresaM, IDS.empresaN] };
  await admin.ordenCompraLinea.deleteMany({ where: { empresaId: empresas } });
  await admin.ordenCompra.deleteMany({ where: { empresaId: empresas } });
  await admin.numeracion.deleteMany({ where: { empresaId: empresas } });
  await admin.configuracionProformas.deleteMany({ where: { empresaId: empresas } });
  await admin.auditoria.deleteMany({ where: { empresaId: empresas } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Crear', () => {
  it('ejemplo 4: 2 kg a S/ 3,100 el kg de un producto en g; IGV 18 %', async () => {
    const orden = await crearOk(IDS.ada);
    expect(orden).toMatchObject({
      numero: 'OC-00000001',
      estado: 'borrador',
      proveedor: {
        id: IDS.proveedor,
        tipoDocumento: 'ruc',
        numeroDocumento: '20600000005',
        nombre: 'Insumos Ficticios SAC',
      },
      almacen: { id: IDS.almacen, nombre: 'Almacén principal' },
      moneda: 'PEN',
      tipoCambio: null,
      fechaEntrega: '2027-01-15',
      condicionPago: 'Crédito 30 días',
      notas: null,
      tasaIgv: '18',
      gravado: '6200.00',
      igv: '1116.00',
      total: '7316.00',
      creadaPor: { id: IDS.ada, nombre: 'Ada Prueba' },
      emision: null,
      anulacion: null,
    });
    expect(orden.lineas).toEqual([
      {
        id: expect.any(String) as unknown,
        productoId: IDS.gramos,
        codigo: 'P-00001',
        descripcion: 'Ácido ficticio',
        unidadProducto: 'g',
        unidad: 'kg',
        cantidad: '2',
        precio: '3100',
        importe: '6200.00',
        cantidadRecibida: '0',
      },
    ]);
    const registros = await admin.auditoria.findMany({ where: { entidadId: orden.id } });
    expect(registros.map((r) => r.accion)).toEqual(['crear_orden_compra']);
    expect(registros[0]?.usuarioId).toBe(IDS.ada);
  });

  it('usa la tasa de IGV configurada en la empresa', async () => {
    await admin.configuracionProformas.create({
      data: { empresaId: IDS.empresaM, serie: 'PF01', tasaIgv: '10', diasVigencia: 0 },
    });
    const orden = await crearOk(IDS.ada);
    expect([orden.tasaIgv, orden.igv, orden.total]).toEqual(['10', '620.00', '6820.00']);
  });

  it('numera por empresa y en orden', async () => {
    expect((await crearOk(IDS.ada)).numero).toBe('OC-00000001');
    expect((await crearOk(IDS.eva)).numero).toBe('OC-00000002');
    const deN = await crearOk(IDS.zoe, {
      ...ORDEN,
      proveedorId: IDS.proveedorN,
      almacenId: IDS.almacenN,
      lineas: [{ productoId: IDS.productoN, unidad: 'kg', cantidad: '1', precio: '5' }],
    });
    expect(deN.numero).toBe('OC-00000001');
  });

  it('dos órdenes a la vez reciben números distintos', async () => {
    const [a, b] = await Promise.all([crearOk(IDS.ada), crearOk(IDS.eva)]);
    expect([a.numero, b.numero].sort()).toEqual(['OC-00000001', 'OC-00000002']);
  });

  it('en dólares guarda el tipo de cambio', async () => {
    const orden = await crearOk(IDS.ada, {
      ...ORDEN,
      moneda: 'USD',
      tipoCambio: '3.750',
      lineas: [{ productoId: IDS.gramos, unidad: 'kg', cantidad: '5', precio: '7' }],
    });
    expect([orden.moneda, orden.tipoCambio, orden.gravado]).toEqual(['USD', '3.75', '35.00']);
  });

  it.each([
    [
      'unidad de otro tipo',
      { lineas: [{ productoId: IDS.gramos, unidad: 'L', cantidad: '1', precio: '1' }] },
      'Línea 1: P-00001 se maneja en g; no se puede comprar en L',
    ],
    [
      'unidades con decimales',
      { lineas: [{ productoId: IDS.unidades, unidad: 'unidad', cantidad: '1.5', precio: '1' }] },
      'Línea 1: Las unidades van enteras',
    ],
    [
      'producto de otra empresa',
      { lineas: [{ productoId: IDS.productoN, unidad: 'kg', cantidad: '1', precio: '1' }] },
      'Línea 1: el producto no existe en esta empresa',
    ],
    [
      'proveedor desactivado',
      { proveedorId: IDS.proveedorInactivo },
      'El proveedor Proveedor Desactivado está desactivado',
    ],
    [
      'proveedor de otra empresa',
      { proveedorId: IDS.proveedorN },
      'El proveedor elegido no existe en esta empresa',
    ],
    [
      'almacén desactivado',
      { almacenId: IDS.almacenInactivo },
      'El almacén Viejo está desactivado',
    ],
    [
      'almacén de otra empresa',
      { almacenId: IDS.almacenN },
      'El almacén elegido no existe en esta empresa',
    ],
  ])('rechaza %s', async (_caso, cambio, error) => {
    const { estado, cuerpo } = await crear(IDS.ada, { ...ORDEN, ...cambio });
    expect(estado).toBe(400);
    expect(mensaje(cuerpo)).toBe(error);
    expect(await admin.ordenCompra.count({ where: { empresaId: IDS.empresaM } })).toBe(0);
  });
});

describe('Emitir, editar y anular', () => {
  it('emite solo la versión vista; una emitida editada vuelve a borrador', async () => {
    const orden = await crearOk(IDS.ada);
    const vieja = await accion(IDS.ada, orden, 'emitir', {
      actualizadoEn: '2020-01-01T00:00:00.000Z',
    });
    expect(vieja.estado).toBe(409);
    expect(mensaje(vieja.cuerpo)).toBe(
      'La orden cambió mientras la veías: vuelve a abrirla antes de emitirla',
    );

    const emitida = await emitirOk(IDS.eva, orden);
    expect(emitida.estado).toBe('emitida');
    expect(emitida.emision?.por).toEqual({ id: IDS.eva, nombre: 'Eva Prueba' });
    const otraVez = await accion(IDS.ada, emitida, 'emitir', {
      actualizadoEn: emitida.actualizadoEn,
    });
    expect(otraVez.estado).toBe(409);
    expect(mensaje(otraVez.cuerpo)).toBe('Solo se emite un borrador: esta orden está emitida');

    const { estado, cuerpo } = await pedir(`/ordenes-compra/${orden.id}`, {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { ...ORDEN, notas: 'Entregar en la mañana' },
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    const editada = ordenCompraSchema.parse(cuerpo);
    expect([editada.estado, editada.emision, editada.notas, editada.numero]).toEqual([
      'borrador',
      null,
      'Entregar en la mañana',
      'OC-00000001',
    ]);
    const registros = await admin.auditoria.findMany({
      where: { entidadId: orden.id },
      orderBy: { fecha: 'asc' },
      select: { accion: true, valorAnterior: true, valorNuevo: true },
    });
    expect(registros.map((r) => r.accion)).toEqual([
      'crear_orden_compra',
      'cambiar_estado_orden_compra',
      'editar_orden_compra',
    ]);
    expect(registros[2]).toMatchObject({
      valorAnterior: { estado: 'Emitida', notas: null },
      valorNuevo: { estado: 'Borrador', notas: 'Entregar en la mañana' },
    });
  });

  it('dos personas emiten a la vez: solo una lo logra', async () => {
    const orden = await crearOk(IDS.ada);
    const respuestas = await Promise.all([
      accion(IDS.ada, orden, 'emitir', { actualizadoEn: orden.actualizadoEn }),
      accion(IDS.eva, orden, 'emitir', { actualizadoEn: orden.actualizadoEn }),
    ]);
    expect(respuestas.map((r) => r.estado).sort()).toEqual([200, 409]);
    const cambios = await admin.auditoria.count({
      where: { entidadId: orden.id, accion: 'cambiar_estado_orden_compra' },
    });
    expect(cambios).toBe(1);
  });

  it('anula con motivo; no se deshace ni se edita', async () => {
    const orden = await emitirOk(IDS.ada, await crearOk(IDS.ada));
    const sinMotivo = await accion(IDS.eva, orden, 'anular', { motivo: ' ' });
    expect(sinMotivo.estado).toBe(400);

    const { estado, cuerpo } = await accion(IDS.eva, orden, 'anular', {
      motivo: 'Proveedor sin stock',
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    const anulada = ordenCompraSchema.parse(cuerpo);
    expect(anulada.estado).toBe('anulada');
    expect(anulada.anulacion).toMatchObject({
      por: { id: IDS.eva, nombre: 'Eva Prueba' },
      motivo: 'Proveedor sin stock',
    });
    // La emisión se conserva como historia.
    expect(anulada.emision?.por.id).toBe(IDS.ada);

    const otraVez = await accion(IDS.ada, orden, 'anular', { motivo: 'Otra vez' });
    expect([otraVez.estado, mensaje(otraVez.cuerpo)]).toEqual([409, 'Esta orden ya está anulada']);
    const editar = await pedir(`/ordenes-compra/${orden.id}`, {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: ORDEN,
    });
    expect([editar.estado, mensaje(editar.cuerpo)]).toEqual([
      409,
      'Esta orden ya no se puede editar: está anulada',
    ]);
  });

  it('con algo recibido no se edita ni se anula', async () => {
    const orden = await emitirOk(IDS.ada, await crearOk(IDS.ada));
    // La recepción (tarea 4c) hará esto; aquí se simula.
    await admin.ordenCompra.update({
      where: { id: orden.id },
      data: { estado: 'recibida_parcial' },
    });
    const anular = await accion(IDS.ada, orden, 'anular', { motivo: 'Ya no' });
    expect([anular.estado, mensaje(anular.cuerpo)]).toEqual([
      409,
      'Esta orden ya tiene productos recibidos: no se puede anular',
    ]);
    const editar = await pedir(`/ordenes-compra/${orden.id}`, {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: ORDEN,
    });
    expect(editar.estado).toBe(409);
  });
});

describe('Listado', () => {
  it('busca por número o proveedor y filtra por estado', async () => {
    const a = await crearOk(IDS.ada);
    await emitirOk(IDS.ada, await crearOk(IDS.ada));
    const lista = async (consulta: string) => {
      const { estado, cuerpo } = await pedir(`/ordenes-compra${consulta}`, { usuario: IDS.eva });
      expect(estado).toBe(200);
      return respuestaOrdenesCompraSchema.parse(cuerpo);
    };
    expect((await lista('')).total).toBe(2);
    expect((await lista('?busqueda=OC-00000001')).elementos.map((o) => o.id)).toEqual([a.id]);
    expect((await lista('?busqueda=1')).elementos.map((o) => o.id)).toEqual([a.id]);
    expect((await lista('?busqueda=ficticios')).total).toBe(2);
    expect((await lista('?busqueda=20600000005')).total).toBe(2);
    expect((await lista('?estado=emitida')).elementos.map((o) => o.numero)).toEqual([
      'OC-00000002',
    ]);
    expect((await pedir('/ordenes-compra?estado=otro', { usuario: IDS.eva })).estado).toBe(400);
  });
});

describe('Permisos (plan aprobado)', () => {
  it('el Encargado crea, emite y anula', async () => {
    const orden = await emitirOk(IDS.eva, await crearOk(IDS.eva));
    expect((await accion(IDS.eva, orden, 'anular', { motivo: 'Prueba' })).estado).toBe(200);
  });

  it.each([
    ['Almacén', IDS.alma],
    ['Vendedor', IDS.vito],
    ['Solo lectura', IDS.lea],
  ])('%s no ve ni cambia órdenes de compra (tienen costos)', async (_rol, quien) => {
    const orden = await crearOk(IDS.ada);
    for (const ruta of [
      '/ordenes-compra',
      `/ordenes-compra/${orden.id}`,
      '/ordenes-compra/configuracion',
    ]) {
      expect(await pedir(ruta, { usuario: quien })).toMatchObject(SIN_PERMISO);
    }
    expect(await crear(quien)).toMatchObject(SIN_PERMISO);
    expect(
      await pedir(`/ordenes-compra/${orden.id}`, { usuario: quien, metodo: 'PUT', cuerpo: ORDEN }),
    ).toMatchObject(SIN_PERMISO);
    expect(
      await accion(quien, orden, 'emitir', { actualizadoEn: orden.actualizadoEn }),
    ).toMatchObject(SIN_PERMISO);
    expect(await accion(quien, orden, 'anular', { motivo: 'No' })).toMatchObject(SIN_PERMISO);
  });
});

describe('Aislamiento entre empresas', () => {
  it('N no ve, no abre ni cambia órdenes de M', async () => {
    const orden = await crearOk(IDS.ada);
    const lista = await pedir('/ordenes-compra', { usuario: IDS.zoe });
    expect(respuestaOrdenesCompraSchema.parse(lista.cuerpo).elementos).toEqual([]);
    expect((await pedir(`/ordenes-compra/${orden.id}`, { usuario: IDS.zoe })).estado).toBe(404);
    const editar = await pedir(`/ordenes-compra/${orden.id}`, {
      usuario: IDS.zoe,
      metodo: 'PUT',
      cuerpo: {
        ...ORDEN,
        proveedorId: IDS.proveedorN,
        almacenId: IDS.almacenN,
        lineas: [{ productoId: IDS.productoN, unidad: 'kg', cantidad: '1', precio: '1' }],
      },
    });
    expect(editar.estado).toBe(404);
    expect(
      (await accion(IDS.zoe, orden, 'emitir', { actualizadoEn: orden.actualizadoEn })).estado,
    ).toBe(404);
    expect((await accion(IDS.zoe, orden, 'anular', { motivo: 'Intruso' })).estado).toBe(404);
  });

  it('en la base (RLS): la API de N no lee ni cambia filas de M, ni las borra', async () => {
    const orden = await crearOk(IDS.ada);
    const bd = new BaseDatosService(urlApiPruebas);
    const enN = { empresaId: IDS.empresaN, usuarioId: IDS.zoe };
    try {
      const [ordenes, lineas] = await bd.enEmpresa(enN, (tx) =>
        Promise.all([
          tx.ordenCompra.findMany({ where: { empresaId: IDS.empresaM } }),
          tx.ordenCompraLinea.findMany({ where: { empresaId: IDS.empresaM } }),
        ]),
      );
      expect([ordenes, lineas]).toEqual([[], []]);
      const cambiadas = await bd.enEmpresa(enN, (tx) =>
        tx.ordenCompra.updateMany({ where: { id: orden.id }, data: { notas: 'X' } }),
      );
      expect(cambiadas.count).toBe(0);
      const borradas = await bd.enEmpresa(enN, (tx) =>
        tx.ordenCompraLinea.deleteMany({ where: { empresaId: IDS.empresaM } }),
      );
      expect(borradas.count).toBe(0);
      await expect(
        bd.enEmpresa({ empresaId: IDS.empresaM, usuarioId: IDS.ada }, (tx) =>
          tx.ordenCompra.deleteMany({ where: { id: orden.id } }),
        ),
      ).rejects.toThrow(/permission denied/);
      await expect(
        bd.enEmpresa({ empresaId: IDS.empresaM, usuarioId: IDS.ada }, (tx) =>
          tx.ordenCompra.updateMany({ where: { id: orden.id }, data: { correlativo: 9 } }),
        ),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await bd.onModuleDestroy();
    }
    expect(await admin.ordenCompraLinea.count({ where: { ordenId: orden.id } })).toBe(1);
  });
});
