// Auditoría por HTTP, con PostgreSQL real.
// Ejemplos aprobados por el usuario (tarea 5 del paso 1).
import { ROLES_BASE, respuestaAuditoriaSchema } from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa M: Alma (Administradora), Ciro (Encargado), Dina (Vendedora), Eloy (Solo lectura).
// Empresa N: Nadia (Administradora) y Fede (Vendedor).
const IDS = {
  empresaM: '00000000-0000-4000-8000-0000000002e1',
  empresaN: '00000000-0000-4000-8000-0000000002e2',
  alma: '00000000-0000-4000-8000-0000000002a1',
  ciro: '00000000-0000-4000-8000-0000000002b1',
  dina: '00000000-0000-4000-8000-0000000002c1',
  eloy: '00000000-0000-4000-8000-0000000002d1',
  nadia: '00000000-0000-4000-8000-0000000002f1',
  fede: '00000000-0000-4000-8000-0000000002f2',
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;
let rolesM: Awaited<ReturnType<typeof crearEmpresaConRoles>>;
let membresias: Record<'dina' | 'eloy' | 'fede', string>;
// Registros de la empresa M que se usan en los filtros.
let r1: string; // 9 de marzo, 23:30 en Lima (10 de marzo en UTC): Alma cambia el rol de Dina
let r2: string; // 10 de marzo, 00:30 en Lima: Ciro desactiva a Eloy

const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

async function ver(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/auditoria${consulta}`, { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaAuditoriaSchema.parse(cuerpo);
}

beforeAll(async () => {
  admin = clienteAdmin();
  rolesM = await crearEmpresaConRoles(admin, {
    id: IDS.empresaM,
    ruc: '20999999931',
    razonSocial: 'Empresa Prueba M2 S.A.C.',
  });
  const rolesN = await crearEmpresaConRoles(admin, {
    id: IDS.empresaN,
    ruc: '20999999932',
    razonSocial: 'Empresa Prueba N2 S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.alma, correo: 'alma@ejemplo.test', nombre: 'Alma Prueba' },
      { id: IDS.ciro, correo: 'ciro@ejemplo.test', nombre: 'Ciro Prueba' },
      { id: IDS.dina, correo: 'dina@ejemplo.test', nombre: 'Dina Prueba' },
      { id: IDS.eloy, correo: 'eloy@ejemplo.test', nombre: 'Eloy Prueba' },
      { id: IDS.nadia, correo: 'nadia@ejemplo.test', nombre: 'Nadia Prueba' },
      { id: IDS.fede, correo: 'fede@ejemplo.test', nombre: 'Fede Prueba' },
    ],
  });
  const crear = (empresaId: string, usuarioId: string, rolId: string) =>
    admin.membresia.create({ data: { empresaId, usuarioId, rolId }, select: { id: true } });
  await crear(IDS.empresaM, IDS.alma, rolesM.administrador);
  await crear(IDS.empresaM, IDS.ciro, rolesM.encargado);
  membresias = {
    dina: (await crear(IDS.empresaM, IDS.dina, rolesM.vendedor)).id,
    eloy: (await crear(IDS.empresaM, IDS.eloy, rolesM.solo_lectura)).id,
    fede: (await crear(IDS.empresaN, IDS.fede, rolesN.vendedor)).id,
  };
  await crear(IDS.empresaN, IDS.nadia, rolesN.administrador);

  // 25 registros en M: 23 invitaciones del 5 de marzo, más r1 y r2.
  await admin.auditoria.createMany({
    data: Array.from({ length: 23 }, (_, i) => ({
      empresaId: IDS.empresaM,
      usuarioId: IDS.alma,
      fecha: new Date(Date.UTC(2026, 2, 5, 15, i)),
      entidad: 'membresia',
      entidadId: membresias.dina,
      accion: 'invitar',
      valorNuevo: { correo: 'dina@ejemplo.test', rol: 'vendedor', activa: true },
    })),
  });
  r1 = (
    await admin.auditoria.create({
      data: {
        empresaId: IDS.empresaM,
        usuarioId: IDS.alma,
        fecha: new Date('2026-03-10T04:30:00Z'),
        entidad: 'membresia',
        entidadId: membresias.dina,
        accion: 'cambiar_rol',
        valorAnterior: { rol: 'vendedor' },
        valorNuevo: { rol: 'encargado' },
      },
    })
  ).id;
  r2 = (
    await admin.auditoria.create({
      data: {
        empresaId: IDS.empresaM,
        usuarioId: IDS.ciro,
        fecha: new Date('2026-03-10T05:30:00Z'),
        entidad: 'membresia',
        entidadId: membresias.eloy,
        accion: 'desactivar',
        valorAnterior: { activa: true },
        valorNuevo: { activa: false },
      },
    })
  ).id;
  // 2 registros en N, del mismo día que r1.
  await admin.auditoria.createMany({
    data: [0, 1].map((i) => ({
      empresaId: IDS.empresaN,
      usuarioId: IDS.nadia,
      fecha: new Date(Date.UTC(2026, 2, 10, 4, i)),
      entidad: 'membresia',
      entidadId: membresias.fede,
      accion: 'cambiar_rol',
      valorAnterior: { rol: 'vendedor' },
      valorNuevo: { rol: 'encargado' },
    })),
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('GET /auditoria', () => {
  it('ejemplo 1: la Administradora ve la auditoría de su empresa, lo más nuevo primero', async () => {
    const pagina = await ver(IDS.alma);
    expect(pagina.total).toBe(25);
    expect(pagina.elementos.slice(0, 2)).toEqual([
      {
        id: r2,
        fecha: '2026-03-10T05:30:00.000Z',
        autor: { id: IDS.ciro, nombre: 'Ciro Prueba' },
        tipo: 'desactivar',
        objetivo: 'Eloy Prueba',
        detalle: ['Estado: Activa → Desactivada'],
      },
      {
        id: r1,
        fecha: '2026-03-10T04:30:00.000Z',
        autor: { id: IDS.alma, nombre: 'Alma Prueba' },
        tipo: 'cambiar_rol',
        objetivo: 'Dina Prueba',
        detalle: ['Rol: Vendedor → Encargado de área'],
      },
    ]);
    expect(pagina.autores).toEqual([
      { id: IDS.alma, nombre: 'Alma Prueba' },
      { id: IDS.ciro, nombre: 'Ciro Prueba' },
    ]);
  });

  it('ejemplo 2: nunca ve registros de otra empresa', async () => {
    const todos = [
      ...(await ver(IDS.alma)).elementos,
      ...(await ver(IDS.alma, '?pagina=2')).elementos,
    ];
    expect(todos).toHaveLength(25);
    expect(todos.some((r) => r.objetivo === 'Fede Prueba')).toBe(false);
    expect(await ver(IDS.alma, `?usuarioId=${IDS.nadia}`)).toMatchObject({ total: 0 });
    expect((await ver(IDS.nadia)).total).toBe(2);
  });

  it('ejemplo 3: Encargado, Vendedor y Solo lectura no tienen permiso', async () => {
    for (const quien of [IDS.ciro, IDS.dina, IDS.eloy]) {
      expect(await pedir('/auditoria', { usuario: quien })).toMatchObject(SIN_PERMISO);
    }
  });

  it('ejemplo 5: filtra por día de Lima, por usuario y por tipo', async () => {
    const ids = async (consulta: string) =>
      (await ver(IDS.alma, consulta)).elementos.map((r) => r.id);
    // A las 23:30 del 9 en Lima ya es día 10 en UTC: cuenta como día 9.
    expect(await ids('?desde=2026-03-09&hasta=2026-03-09')).toEqual([r1]);
    expect(await ids('?desde=2026-03-10&hasta=2026-03-10')).toEqual([r2]);
    expect(await ids('?desde=2026-03-09')).toEqual([r2, r1]);
    expect((await ver(IDS.alma, '?hasta=2026-03-05')).total).toBe(23);
    expect(await ids(`?usuarioId=${IDS.ciro}`)).toEqual([r2]);
    expect(await ids('?tipo=cambiar_rol')).toEqual([r1]);
    expect(await ids(`?tipo=cambiar_rol&usuarioId=${IDS.ciro}`)).toEqual([]);
  });

  it('rechaza filtros no válidos', async () => {
    expect(
      await pedir('/auditoria?desde=2026-03-10&hasta=2026-03-09', { usuario: IDS.alma }),
    ).toMatchObject({
      estado: 400,
      cuerpo: { message: ['La fecha inicial no puede ser posterior a la final'] },
    });
    expect((await pedir('/auditoria?tipo=borrar', { usuario: IDS.alma })).estado).toBe(400);
  });

  it('ejemplo 6: con 25 registros, la página 1 trae 20 y la 2 trae 5', async () => {
    expect(await ver(IDS.alma)).toMatchObject({ total: 25, pagina: 1, porPagina: 20 });
    expect((await ver(IDS.alma)).elementos).toHaveLength(20);
    expect((await ver(IDS.alma, '?pagina=2')).elementos).toHaveLength(5);
    expect((await ver(IDS.alma, '?pagina=3')).elementos).toHaveLength(0);
  });

  it('un cambio hecho por la API aparece en la auditoría, en frases', async () => {
    const cambio = await pedir(`/usuarios/${IDS.fede}/rol`, {
      usuario: IDS.nadia,
      metodo: 'PUT',
      cuerpo: { rolCodigo: 'solo_lectura' },
    });
    expect(cambio.estado).toBe(200);
    expect((await ver(IDS.nadia)).elementos[0]).toMatchObject({
      autor: { id: IDS.nadia, nombre: 'Nadia Prueba' },
      tipo: 'cambiar_rol',
      objetivo: 'Fede Prueba',
      detalle: ['Rol: Vendedor → Solo lectura'],
    });
  });
});

describe('permiso "Ver auditoría"', () => {
  it('ejemplo 4: no se le puede dar a otro rol', async () => {
    expect(
      await pedir(`/roles/${rolesM.encargado}/permisos`, {
        usuario: IDS.alma,
        metodo: 'PUT',
        cuerpo: { permisos: ['empresa.ver', 'auditoria.ver'] },
      }),
    ).toMatchObject({ estado: 409, cuerpo: { message: 'Ese permiso es solo del Administrador' } });
    const guardados = await admin.rolPermiso.findMany({ where: { rolId: rolesM.encargado } });
    // Sin cambios: quedan los permisos con los que empezó el Encargado.
    expect(guardados.map((p) => p.permiso).sort()).toEqual(
      [...ROLES_BASE.encargado.permisos].sort(),
    );
  });

  it('aunque estuviera guardado en otro rol, no da acceso', async () => {
    await admin.rolPermiso.create({
      data: { empresaId: IDS.empresaM, rolId: rolesM.solo_lectura, permiso: 'auditoria.ver' },
    });
    try {
      expect(await pedir('/auditoria', { usuario: IDS.eloy })).toMatchObject(SIN_PERMISO);
    } finally {
      await admin.rolPermiso.deleteMany({
        where: { rolId: rolesM.solo_lectura, permiso: 'auditoria.ver' },
      });
    }
  });
});

describe('la auditoría no se puede cambiar', () => {
  it('ejemplo 7: la API no puede modificar ni borrar un registro', async () => {
    const bd = new BaseDatosService(urlApiPruebas);
    const contexto = { empresaId: IDS.empresaM, usuarioId: IDS.alma };
    try {
      await expect(
        bd.enEmpresa(contexto, (tx) =>
          tx.auditoria.update({ where: { id: r1 }, data: { accion: 'otra' } }),
        ),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        bd.enEmpresa(contexto, (tx) => tx.auditoria.deleteMany({ where: { id: r1 } })),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await bd.onModuleDestroy();
    }
    expect(await admin.auditoria.findUniqueOrThrow({ where: { id: r1 } })).toMatchObject({
      accion: 'cambiar_rol',
    });
  });
});
