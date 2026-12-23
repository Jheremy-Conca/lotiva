// Almacenes y proveedores (paso 4, tarea 4a), con PostgreSQL real. Permisos según el plan
// aprobado: almacenes solo el Administrador; proveedores los edita el Encargado.
import {
  almacenSchema,
  proveedorSchema,
  respuestaAlmacenesSchema,
  respuestaProveedoresSchema,
} from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa W: Ada (Administradora), Eva (Encargada), Alma (Almacén), Vito (Vendedor) y
// Lea (Solo lectura). Empresa Z: Zoe (Administradora).
const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaW: id('ce1'),
  empresaZ: id('ce2'),
  ada: id('ca1'),
  eva: id('ca2'),
  alma: id('ca3'),
  vito: id('ca4'),
  lea: id('ca5'),
  zoe: id('ca6'),
} as const;

// RUC ficticios con formato válido.
const RUC_1 = '20600000005';
const RUC_2 = '20600000013';
const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };
const PROVEEDOR = {
  tipoDocumento: 'ruc',
  numeroDocumento: RUC_1,
  nombre: 'Químicos Ficticios SAC',
};

let admin: PrismaClient;
let prueba: AppPrueba;

const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

async function almacenes(quien: string) {
  const { estado, cuerpo } = await pedir('/almacenes', { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaAlmacenesSchema.parse(cuerpo);
}

async function crearAlmacen(quien: string, datos: object) {
  return pedir('/almacenes', { usuario: quien, metodo: 'POST', cuerpo: datos });
}

async function crearProveedor(quien: string, datos: object = PROVEEDOR) {
  return pedir('/proveedores', { usuario: quien, metodo: 'POST', cuerpo: datos });
}

async function crearProveedorOk(quien: string, datos: object = PROVEEDOR) {
  const { estado, cuerpo } = await crearProveedor(quien, datos);
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return proveedorSchema.parse(cuerpo);
}

async function proveedores(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/proveedores${consulta}`, { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaProveedoresSchema.parse(cuerpo);
}

const auditoria = (entidadId: string) =>
  admin.auditoria.findMany({
    where: { entidadId },
    orderBy: { fecha: 'asc' },
    select: { accion: true, usuarioId: true, valorAnterior: true, valorNuevo: true },
  });

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesW = await crearEmpresaConRoles(admin, {
    id: IDS.empresaW,
    ruc: '20999999881',
    razonSocial: 'Empresa Prueba W S.A.C.',
  });
  const rolesZ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaZ,
    ruc: '20999999882',
    razonSocial: 'Empresa Prueba Z S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.ada, correo: 'ada.almacenes@ejemplo.test', nombre: 'Ada Prueba' },
      { id: IDS.eva, correo: 'eva.almacenes@ejemplo.test', nombre: 'Eva Prueba' },
      { id: IDS.alma, correo: 'alma.almacenes@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.vito, correo: 'vito.almacenes@ejemplo.test', nombre: 'Vito Prueba' },
      { id: IDS.lea, correo: 'lea.almacenes@ejemplo.test', nombre: 'Lea Prueba' },
      { id: IDS.zoe, correo: 'zoe.almacenes@ejemplo.test', nombre: 'Zoe Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaW, usuarioId: IDS.ada, rolId: rolesW.administrador },
      { empresaId: IDS.empresaW, usuarioId: IDS.eva, rolId: rolesW.encargado },
      { empresaId: IDS.empresaW, usuarioId: IDS.alma, rolId: rolesW.almacen },
      { empresaId: IDS.empresaW, usuarioId: IDS.vito, rolId: rolesW.vendedor },
      { empresaId: IDS.empresaW, usuarioId: IDS.lea, rolId: rolesW.solo_lectura },
      { empresaId: IDS.empresaZ, usuarioId: IDS.zoe, rolId: rolesZ.administrador },
    ],
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Almacenes', () => {
  it('el Administrador crea y edita; queda en la auditoría', async () => {
    const { estado, cuerpo } = await crearAlmacen(IDS.ada, {
      nombre: '  Almacén Lurín ',
      direccion: 'Av. Ficticia 456',
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(201);
    const creado = almacenSchema.parse(cuerpo);
    expect(creado).toMatchObject({ nombre: 'Almacén Lurín', activo: true });

    const editado = await pedir(`/almacenes/${creado.id}`, {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { nombre: 'Almacén Lurín 2', direccion: 'Av. Ficticia 456' },
    });
    expect(editado.estado).toBe(200);
    expect(await auditoria(creado.id)).toEqual([
      {
        accion: 'crear_almacen',
        usuarioId: IDS.ada,
        valorAnterior: null,
        valorNuevo: { nombre: 'Almacén Lurín', direccion: 'Av. Ficticia 456' },
      },
      {
        accion: 'editar_almacen',
        usuarioId: IDS.ada,
        valorAnterior: { nombre: 'Almacén Lurín' },
        valorNuevo: { nombre: 'Almacén Lurín 2' },
      },
    ]);
  });

  it('el nombre no se repite en la empresa, sin importar mayúsculas; en otra empresa sí', async () => {
    expect((await crearAlmacen(IDS.ada, { nombre: 'Tienda Centro' })).estado).toBe(201);
    const repetido = await crearAlmacen(IDS.ada, { nombre: 'TIENDA centro' });
    expect(repetido.estado).toBe(409);
    expect(JSON.stringify(repetido.cuerpo)).toContain('Ya hay un almacén con ese nombre');
    expect((await crearAlmacen(IDS.zoe, { nombre: 'Tienda Centro' })).estado).toBe(201);
  });

  it('todos los roles los ven; solo el Administrador los crea, edita o desactiva', async () => {
    for (const quien of [IDS.eva, IDS.alma, IDS.vito, IDS.lea]) {
      expect((await almacenes(quien)).length).toBeGreaterThan(0);
      expect(await crearAlmacen(quien, { nombre: `Intento ${quien}` })).toMatchObject(SIN_PERMISO);
    }
    const [primero] = await almacenes(IDS.ada);
    expect(
      await pedir(`/almacenes/${primero?.id ?? ''}/activo`, {
        usuario: IDS.eva,
        metodo: 'PUT',
        cuerpo: { activo: false },
      }),
    ).toMatchObject(SIN_PERMISO);
  });

  it('se desactiva y reactiva, pero siempre queda al menos uno activo', async () => {
    const { cuerpo } = await crearAlmacen(IDS.zoe, { nombre: 'Único de Z' });
    const unico = almacenSchema.parse(cuerpo);
    // En Z hay dos: "Tienda Centro" y "Único de Z".
    const tienda = (await almacenes(IDS.zoe)).find((a) => a.nombre === 'Tienda Centro');
    const cambiar = (almacenId: string, activo: boolean) =>
      pedir(`/almacenes/${almacenId}/activo`, {
        usuario: IDS.zoe,
        metodo: 'PUT',
        cuerpo: { activo },
      });
    expect((await cambiar(tienda?.id ?? '', false)).estado).toBe(200);
    const ultimo = await cambiar(unico.id, false);
    expect(ultimo.estado).toBe(409);
    expect(JSON.stringify(ultimo.cuerpo)).toContain('al menos un almacén activo');
    expect((await cambiar(tienda?.id ?? '', true)).estado).toBe(200);
    expect((await cambiar(unico.id, false)).estado).toBe(200);
    const lista = await almacenes(IDS.zoe);
    expect(lista.map((a) => [a.nombre, a.activo])).toEqual([
      ['Tienda Centro', true],
      ['Único de Z', false],
    ]);
  });
});

describe('Proveedores', () => {
  it('el Encargado crea y edita; la auditoría guarda solo lo que cambió', async () => {
    const creado = await crearProveedorOk(IDS.eva, {
      ...PROVEEDOR,
      contacto: 'Juan Ficticio',
      telefono: '999 000 111',
    });
    expect(creado).toMatchObject({ activo: true, correo: null, contacto: 'Juan Ficticio' });
    const { estado } = await pedir(`/proveedores/${creado.id}`, {
      usuario: IDS.eva,
      metodo: 'PUT',
      cuerpo: { ...PROVEEDOR, contacto: 'Juan Ficticio', telefono: '999 000 222' },
    });
    expect(estado).toBe(200);
    const registros = await auditoria(creado.id);
    expect(registros.map((r) => r.accion)).toEqual(['crear_proveedor', 'editar_proveedor']);
    expect(registros[1]).toMatchObject({
      valorAnterior: { contacto: 'Juan Ficticio · 999 000 111' },
      valorNuevo: { contacto: 'Juan Ficticio · 999 000 222' },
    });
  });

  it('el documento no se repite en la empresa y responde con el existente', async () => {
    const otro = { ...PROVEEDOR, numeroDocumento: RUC_2, nombre: 'Otro Ficticio' };
    const primero = await crearProveedorOk(IDS.ada, otro);
    const { estado, cuerpo } = await crearProveedor(IDS.eva, otro);
    expect(estado).toBe(409);
    expect(cuerpo).toMatchObject({ proveedorId: primero.id });
    // Dos a la vez: solo uno se registra.
    const extranjero = {
      tipoDocumento: 'extranjero',
      numeroDocumento: 'us-9911',
      nombre: 'Supplier Ficticio Inc.',
    };
    const resultados = await Promise.all([
      crearProveedor(IDS.ada, extranjero),
      crearProveedor(IDS.eva, extranjero),
    ]);
    expect(resultados.map((r) => r.estado).sort()).toEqual([201, 409]);
    expect((await proveedores(IDS.ada, '?busqueda=US-99')).elementos[0]).toMatchObject({
      numeroDocumento: 'US-9911',
    });
  });

  it('Almacén y Solo lectura los ven pero no los editan; el Vendedor no los ve', async () => {
    for (const quien of [IDS.alma, IDS.lea]) {
      expect((await proveedores(quien)).total).toBeGreaterThan(0);
      expect(
        await crearProveedor(quien, { ...PROVEEDOR, numeroDocumento: '20123456786' }),
      ).toMatchObject(SIN_PERMISO);
    }
    expect(await pedir('/proveedores', { usuario: IDS.vito })).toMatchObject(SIN_PERMISO);
  });

  it('se desactiva sin borrarse y el listado filtra por estado', async () => {
    const proveedor = await crearProveedorOk(IDS.ada, {
      ...PROVEEDOR,
      numeroDocumento: '10123456781',
      nombre: 'Persona Ficticia',
    });
    const { estado } = await pedir(`/proveedores/${proveedor.id}/activo`, {
      usuario: IDS.eva,
      metodo: 'PUT',
      cuerpo: { activo: false },
    });
    expect(estado).toBe(200);
    const nombres = async (consulta: string) =>
      (await proveedores(IDS.ada, consulta)).elementos.map((p) => p.nombre);
    expect(await nombres('?estado=activos')).not.toContain('Persona Ficticia');
    expect(await nombres('?estado=desactivados')).toEqual(['Persona Ficticia']);
    expect((await auditoria(proveedor.id)).at(-1)).toMatchObject({
      accion: 'desactivar',
      valorNuevo: { activo: false },
    });
  });
});

describe('Aislamiento entre empresas', () => {
  it('Z no ve, no abre ni cambia almacenes ni proveedores de W', async () => {
    const deW = await crearProveedorOk(IDS.ada, {
      ...PROVEEDOR,
      numeroDocumento: '20999999990',
      nombre: 'Solo de W',
    });
    const almacenDeW = (await almacenes(IDS.ada))[0];
    expect((await almacenes(IDS.zoe)).map((a) => a.id)).not.toContain(almacenDeW?.id);
    expect((await proveedores(IDS.zoe)).elementos).toEqual([]);
    expect((await pedir(`/proveedores/${deW.id}`, { usuario: IDS.zoe })).estado).toBe(404);
    expect(
      (
        await pedir(`/proveedores/${deW.id}`, {
          usuario: IDS.zoe,
          metodo: 'PUT',
          cuerpo: PROVEEDOR,
        })
      ).estado,
    ).toBe(404);
    expect(
      (
        await pedir(`/almacenes/${almacenDeW?.id ?? ''}`, {
          usuario: IDS.zoe,
          metodo: 'PUT',
          cuerpo: { nombre: 'Intruso' },
        })
      ).estado,
    ).toBe(404);
  });

  it('en la base (RLS): la API de Z no lee ni cambia filas de W, ni las borra', async () => {
    const bd = new BaseDatosService(urlApiPruebas);
    const enZ = { empresaId: IDS.empresaZ, usuarioId: IDS.zoe };
    try {
      const [vistosAlmacenes, vistosProveedores] = await bd.enEmpresa(enZ, (tx) =>
        Promise.all([
          tx.almacen.findMany({ where: { empresaId: IDS.empresaW } }),
          tx.proveedor.findMany({ where: { empresaId: IDS.empresaW } }),
        ]),
      );
      expect(vistosAlmacenes).toEqual([]);
      expect(vistosProveedores).toEqual([]);
      const cambiados = await bd.enEmpresa(enZ, (tx) =>
        tx.proveedor.updateMany({ where: { empresaId: IDS.empresaW }, data: { nombre: 'X' } }),
      );
      expect(cambiados.count).toBe(0);
      await expect(
        bd.enEmpresa(enZ, (tx) =>
          tx.almacen.create({ data: { empresaId: IDS.empresaW, nombre: 'Intruso' } }),
        ),
      ).rejects.toThrow(/row-level security/);
      await expect(
        bd.enEmpresa({ empresaId: IDS.empresaW, usuarioId: IDS.ada }, (tx) =>
          tx.proveedor.deleteMany({ where: { empresaId: IDS.empresaW } }),
        ),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
