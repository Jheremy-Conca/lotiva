// Usuarios, roles y permisos por HTTP, con PostgreSQL real.
// Ejemplos aprobados por el usuario (tarea 4 del paso 1).
import {
  PERMISOS,
  ROLES_BASE,
  respuestaRolesSchema,
  respuestaUsuariosSchema,
} from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import { asegurarOtroAdministrador } from '../../src/comun/administradores.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

// Empresa M: Mara (Administradora), Ugo (Encargado), Vera (Vendedora),
//            Leo (Solo lectura) y 22 vendedores más para probar la paginación.
// Empresa N: Nora (Administradora) y Vera (Vendedora).
const IDS = {
  empresaM: '00000000-0000-4000-8000-0000000001e1',
  empresaN: '00000000-0000-4000-8000-0000000001e2',
  mara: '00000000-0000-4000-8000-0000000001a1',
  ugo: '00000000-0000-4000-8000-0000000001b1',
  vera: '00000000-0000-4000-8000-0000000001c1',
  leo: '00000000-0000-4000-8000-0000000001d1',
  nora: '00000000-0000-4000-8000-0000000001f1',
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
let rolesM: Awaited<ReturnType<typeof crearEmpresaConRoles>>;
let rolesN: Awaited<ReturnType<typeof crearEmpresaConRoles>>;

// Permisos con los que empieza el Encargado (incluye los de clientes desde el paso 2).
const ENCARGADO = [...ROLES_BASE.encargado.permisos];
const ENCARGADO_SIN_USUARIOS = ENCARGADO.filter((permiso) => permiso !== 'usuarios.ver');

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };
const UN_ADMINISTRADOR = {
  estado: 409,
  cuerpo: { message: 'La empresa debe tener al menos un Administrador activo' },
};

function cambiarRol(quien: string, usuarioId: string, rolCodigo: string) {
  return pedir(`/usuarios/${usuarioId}/rol`, {
    usuario: quien,
    metodo: 'PUT',
    cuerpo: { rolCodigo },
  });
}

function cambiarActivo(quien: string, usuarioId: string, activa: boolean) {
  return pedir(`/usuarios/${usuarioId}/activo`, {
    usuario: quien,
    metodo: 'PUT',
    cuerpo: { activa },
  });
}

function cambiarPermisos(quien: string, rolId: string, permisos: string[]) {
  return pedir(`/roles/${rolId}/permisos`, { usuario: quien, metodo: 'PUT', cuerpo: { permisos } });
}

async function listar(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/usuarios${consulta}`, { usuario: quien });
  expect(estado).toBe(200);
  return respuestaUsuariosSchema.parse(cuerpo);
}

async function ultimaAuditoria(entidadId: string) {
  return admin.auditoria.findFirstOrThrow({ where: { entidadId }, orderBy: { fecha: 'desc' } });
}

async function membresia(empresaId: string, usuarioId: string) {
  return admin.membresia.findUniqueOrThrow({
    where: { empresaId_usuarioId: { empresaId, usuarioId } },
    include: { rol: true },
  });
}

beforeAll(async () => {
  admin = clienteAdmin();
  rolesM = await crearEmpresaConRoles(admin, {
    id: IDS.empresaM,
    ruc: '20999999921',
    razonSocial: 'Empresa Prueba M S.A.C.',
  });
  rolesN = await crearEmpresaConRoles(admin, {
    id: IDS.empresaN,
    ruc: '20999999922',
    razonSocial: 'Empresa Prueba N S.A.C.',
  });

  const extras = Array.from({ length: 22 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return {
      id: `00000000-0000-4000-8000-0000000019${n}`,
      correo: `extra${n}@ejemplo.test`,
      nombre: `Extra ${n}`,
    };
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.mara, correo: 'mara@ejemplo.test', nombre: 'Mara Prueba' },
      { id: IDS.ugo, correo: 'ugo@ejemplo.test', nombre: 'Ugo Prueba' },
      {
        id: IDS.vera,
        correo: 'vera@ejemplo.test',
        nombre: 'Vera Prueba',
        empresaActivaId: IDS.empresaM,
      },
      { id: IDS.leo, correo: 'leo@ejemplo.test', nombre: 'Leo Prueba' },
      { id: IDS.nora, correo: 'nora@ejemplo.test', nombre: 'Nora Prueba' },
      ...extras,
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaM, usuarioId: IDS.mara, rolId: rolesM.administrador },
      { empresaId: IDS.empresaM, usuarioId: IDS.ugo, rolId: rolesM.encargado },
      { empresaId: IDS.empresaM, usuarioId: IDS.vera, rolId: rolesM.vendedor },
      { empresaId: IDS.empresaM, usuarioId: IDS.leo, rolId: rolesM.solo_lectura },
      ...extras.map((extra) => ({
        empresaId: IDS.empresaM,
        usuarioId: extra.id,
        rolId: rolesM.vendedor,
      })),
      { empresaId: IDS.empresaN, usuarioId: IDS.nora, rolId: rolesN.administrador },
      { empresaId: IDS.empresaN, usuarioId: IDS.vera, rolId: rolesN.vendedor },
    ],
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('GET /usuarios', () => {
  it('ejemplo 1: un Vendedor no puede ver la lista de usuarios', async () => {
    expect(await pedir('/usuarios', { usuario: IDS.vera })).toMatchObject(SIN_PERMISO);
  });

  it('el Encargado ve los miembros de su empresa, de 20 en 20 y por nombre', async () => {
    const primera = await listar(IDS.ugo);
    expect(primera).toMatchObject({ total: 26, pagina: 1, porPagina: 20 });
    expect(primera.elementos).toHaveLength(20);
    expect(primera.elementos[0]).toMatchObject({ nombre: 'Extra 01', activa: true });

    const segunda = await listar(IDS.ugo, '?pagina=2');
    expect(segunda.elementos.map((m) => m.nombre)).toEqual([
      'Extra 21',
      'Extra 22',
      'Leo Prueba',
      'Mara Prueba',
      'Ugo Prueba',
      'Vera Prueba',
    ]);
    expect(segunda.elementos.find((m) => m.nombre === 'Mara Prueba')?.rol.codigo).toBe(
      'administrador',
    );
  });

  it('busca por nombre o por correo, sin importar mayúsculas', async () => {
    expect((await listar(IDS.ugo, '?busqueda=VERA')).elementos.map((m) => m.usuarioId)).toEqual([
      IDS.vera,
    ]);
    expect((await listar(IDS.ugo, '?busqueda=ugo%40')).elementos.map((m) => m.usuarioId)).toEqual([
      IDS.ugo,
    ]);
  });

  it('ejemplo 8: no muestra a quien solo está en otra empresa', async () => {
    expect(await listar(IDS.ugo, '?busqueda=nora')).toMatchObject({ total: 0, elementos: [] });
  });

  it('rechaza una página no válida', async () => {
    expect((await pedir('/usuarios?pagina=0', { usuario: IDS.ugo })).estado).toBe(400);
  });
});

describe('roles y permisos', () => {
  it('muestra los roles de la empresa; el Administrador tiene todo y no se edita', async () => {
    const { estado, cuerpo } = await pedir('/roles', { usuario: IDS.mara });
    expect(estado).toBe(200);
    const roles = respuestaRolesSchema.parse(cuerpo);
    // "almacen" se agregó en el paso 4 (plan aprobado).
    expect(roles.map((r) => r.codigo)).toEqual([
      'administrador',
      'encargado',
      'almacen',
      'vendedor',
      'solo_lectura',
    ]);
    expect(roles[0]).toMatchObject({ editable: false, permisos: [...PERMISOS] });
    expect(roles[1]).toMatchObject({
      id: rolesM.encargado,
      editable: true,
      permisos: ENCARGADO,
    });
  });

  it('un Vendedor no puede ver ni cambiar los roles', async () => {
    expect(await pedir('/roles', { usuario: IDS.vera })).toMatchObject(SIN_PERMISO);
    expect(await cambiarPermisos(IDS.vera, rolesM.vendedor, [...PERMISOS])).toMatchObject(
      SIN_PERMISO,
    );
  });

  it('ejemplo 2: quitar "ver usuarios" al Encargado queda auditado y rige al instante', async () => {
    const { estado } = await cambiarPermisos(IDS.mara, rolesM.encargado, ENCARGADO_SIN_USUARIOS);
    expect(estado).toBe(200);

    expect(await ultimaAuditoria(rolesM.encargado)).toMatchObject({
      empresaId: IDS.empresaM,
      usuarioId: IDS.mara,
      entidad: 'rol',
      accion: 'cambiar_permisos',
      valorAnterior: { permisos: ENCARGADO },
      valorNuevo: { permisos: ENCARGADO_SIN_USUARIOS },
    });
    // Sin volver a iniciar sesión, el Encargado ya no ve la lista.
    expect(await pedir('/usuarios', { usuario: IDS.ugo })).toMatchObject(SIN_PERMISO);

    await cambiarPermisos(IDS.mara, rolesM.encargado, ENCARGADO);
    expect((await pedir('/usuarios', { usuario: IDS.ugo })).estado).toBe(200);
  });

  it('ejemplo 3: nadie puede cambiar los permisos del Administrador', async () => {
    expect(await cambiarPermisos(IDS.mara, rolesM.administrador, ['empresa.ver'])).toMatchObject({
      estado: 409,
      cuerpo: { message: 'Los permisos del Administrador no se pueden cambiar' },
    });
    const guardados = await admin.rolPermiso.count({ where: { rolId: rolesM.administrador } });
    expect(guardados).toBe(PERMISOS.length);
  });

  it('ejemplo 8: no se pueden cambiar los permisos de un rol de otra empresa', async () => {
    expect(await cambiarPermisos(IDS.mara, rolesN.vendedor, [...PERMISOS])).toMatchObject({
      estado: 404,
      cuerpo: { message: 'Ese rol no existe en esta empresa' },
    });
    expect(await admin.rolPermiso.count({ where: { rolId: rolesN.vendedor } })).toBe(
      ROLES_BASE.vendedor.permisos.length,
    );
  });

  it('rechaza un permiso que no existe', async () => {
    expect((await cambiarPermisos(IDS.mara, rolesM.vendedor, ['todo.borrar'])).estado).toBe(400);
  });
});

describe('cambiar el rol de un miembro', () => {
  it('ejemplo 5: de Vendedor a Encargado, queda en la auditoría', async () => {
    const { estado } = await cambiarRol(IDS.mara, IDS.vera, 'encargado');
    expect(estado).toBe(200);
    const actual = await membresia(IDS.empresaM, IDS.vera);
    expect(actual.rol.codigo).toBe('encargado');
    expect(await ultimaAuditoria(actual.id)).toMatchObject({
      usuarioId: IDS.mara,
      entidad: 'membresia',
      accion: 'cambiar_rol',
      valorAnterior: { rol: 'vendedor' },
      valorNuevo: { rol: 'encargado' },
    });
    // En la otra empresa sigue siendo Vendedora.
    expect((await membresia(IDS.empresaN, IDS.vera)).rol.codigo).toBe('vendedor');

    await cambiarRol(IDS.mara, IDS.vera, 'vendedor');
  });

  it('un Vendedor no puede cambiar roles', async () => {
    expect(await cambiarRol(IDS.vera, IDS.leo, 'administrador')).toMatchObject(SIN_PERMISO);
  });

  it('rechaza un rol que no existe', async () => {
    expect(await cambiarRol(IDS.mara, IDS.vera, 'gerente')).toMatchObject({
      estado: 404,
      cuerpo: { message: 'Ese rol no existe en esta empresa' },
    });
  });

  it('ejemplo 8: no se puede cambiar el rol de alguien de otra empresa', async () => {
    expect(await cambiarRol(IDS.mara, IDS.nora, 'vendedor')).toMatchObject({
      estado: 404,
      cuerpo: { message: 'Esa persona no es miembro de esta empresa' },
    });
    expect((await membresia(IDS.empresaN, IDS.nora)).rol.codigo).toBe('administrador');
  });

  it('rechaza un id mal escrito', async () => {
    expect((await cambiarRol(IDS.mara, 'no-es-un-id', 'vendedor')).estado).toBe(400);
  });
});

describe('último Administrador (ejemplo 4)', () => {
  it('el único Administrador no puede quitarse el rol', async () => {
    expect(await cambiarRol(IDS.mara, IDS.mara, 'encargado')).toMatchObject(UN_ADMINISTRADOR);
    expect((await membresia(IDS.empresaM, IDS.mara)).rol.codigo).toBe('administrador');
  });

  it('nadie puede quitarle el rol ni desactivar al único Administrador', async () => {
    // El Encargado recibe permiso para editar usuarios y lo intenta.
    await cambiarPermisos(IDS.mara, rolesM.encargado, [
      'empresa.ver',
      'usuarios.ver',
      'usuarios.editar',
    ]);
    expect(await cambiarRol(IDS.ugo, IDS.mara, 'vendedor')).toMatchObject(UN_ADMINISTRADOR);
    expect(await cambiarActivo(IDS.ugo, IDS.mara, false)).toMatchObject(UN_ADMINISTRADOR);
    expect(await membresia(IDS.empresaM, IDS.mara)).toMatchObject({
      activa: true,
      rol: { codigo: 'administrador' },
    });
    await cambiarPermisos(IDS.mara, rolesM.encargado, ENCARGADO);
  });

  it('si hay dos Administradores, sí se puede quitar el rol o desactivar a uno', async () => {
    expect((await cambiarRol(IDS.mara, IDS.ugo, 'administrador')).estado).toBe(200);
    expect((await cambiarActivo(IDS.mara, IDS.ugo, false)).estado).toBe(200);
    expect((await cambiarActivo(IDS.mara, IDS.ugo, true)).estado).toBe(200);
    expect((await cambiarRol(IDS.mara, IDS.mara, 'encargado')).estado).toBe(200);

    // Se deja todo como estaba.
    expect((await cambiarRol(IDS.ugo, IDS.mara, 'administrador')).estado).toBe(200);
    expect((await cambiarRol(IDS.mara, IDS.ugo, 'encargado')).estado).toBe(200);
  });
});

describe('cambios simultáneos', () => {
  it('si dos Administradores se quitan el rol a la vez, uno de los dos queda', async () => {
    expect((await cambiarRol(IDS.mara, IDS.ugo, 'administrador')).estado).toBe(200);
    const bd = prueba.app.get(BaseDatosService);
    const quitarAdministrador = (usuarioId: string, pausa?: Promise<void>) =>
      bd.enEmpresa({ empresaId: IDS.empresaM, usuarioId }, async (tx) => {
        await asegurarOtroAdministrador(tx, IDS.empresaM, usuarioId);
        await tx.membresia.update({
          where: { empresaId_usuarioId: { empresaId: IDS.empresaM, usuarioId } },
          data: { rolId: rolesM.encargado },
        });
        await pausa;
      });

    // Mara empieza y deja su transacción abierta; Ugo intenta lo mismo en ese momento.
    let continuar = (): void => undefined;
    const pausa = new Promise<void>((resolver) => (continuar = resolver));
    const mara = quitarAdministrador(IDS.mara, pausa);
    await esperar(300);
    const ugo = quitarAdministrador(IDS.ugo);
    await esperar(300);
    continuar();

    const [resultadoMara, resultadoUgo] = await Promise.allSettled([mara, ugo]);
    expect(resultadoMara.status).toBe('fulfilled');
    expect(resultadoUgo).toMatchObject({
      status: 'rejected',
      reason: { message: 'La empresa debe tener al menos un Administrador activo' },
    });
    expect((await membresia(IDS.empresaM, IDS.ugo)).rol.codigo).toBe('administrador');

    // Se deja todo como estaba: Mara Administradora y Ugo Encargado.
    expect((await cambiarRol(IDS.ugo, IDS.mara, 'administrador')).estado).toBe(200);
    expect((await cambiarRol(IDS.mara, IDS.ugo, 'encargado')).estado).toBe(200);
  });
});

describe('desactivar y reactivar', () => {
  it('ejemplo 6: quien se desactiva deja de entrar a esa empresa, pero sigue en las otras', async () => {
    const { estado } = await cambiarActivo(IDS.mara, IDS.vera, false);
    expect(estado).toBe(200);

    const actual = await membresia(IDS.empresaM, IDS.vera);
    expect(actual.activa).toBe(false);
    expect(await ultimaAuditoria(actual.id)).toMatchObject({
      usuarioId: IDS.mara,
      accion: 'desactivar',
      valorAnterior: { activa: true },
      valorNuevo: { activa: false },
    });

    const { cuerpo } = await pedir('/sesion', { usuario: IDS.vera });
    expect(cuerpo).toMatchObject({
      empresas: [{ id: IDS.empresaN }],
      empresaActiva: { id: IDS.empresaN },
    });
    expect(
      (
        await pedir('/sesion/empresa-activa', {
          usuario: IDS.vera,
          metodo: 'PUT',
          cuerpo: { empresaId: IDS.empresaM },
        })
      ).estado,
    ).toBe(403);
  });

  it('sigue en la lista, marcado como inactivo', async () => {
    const lista = await listar(IDS.mara, '?busqueda=vera');
    expect(lista.elementos).toMatchObject([{ usuarioId: IDS.vera, activa: false }]);
  });

  it('no se le puede invitar de nuevo: hay que reactivarlo', async () => {
    expect(
      await pedir('/invitaciones', {
        usuario: IDS.mara,
        metodo: 'POST',
        cuerpo: { correo: 'vera@ejemplo.test', nombre: 'Vera', rolCodigo: 'vendedor' },
      }),
    ).toMatchObject({
      estado: 409,
      cuerpo: {
        message: 'Esa persona está desactivada en esta empresa. Reactívala desde Usuarios',
      },
    });
  });

  it('al reactivarlo vuelve a entrar, y queda en la auditoría', async () => {
    expect((await cambiarActivo(IDS.mara, IDS.vera, true)).estado).toBe(200);
    const actual = await membresia(IDS.empresaM, IDS.vera);
    expect(await ultimaAuditoria(actual.id)).toMatchObject({
      accion: 'reactivar',
      valorAnterior: { activa: false },
      valorNuevo: { activa: true },
    });
    const { cuerpo } = await pedir('/sesion', { usuario: IDS.vera });
    expect(cuerpo).toMatchObject({ empresas: [{ id: IDS.empresaM }, { id: IDS.empresaN }] });
  });

  it('ejemplo 7: nadie puede desactivarse a sí mismo', async () => {
    expect(await cambiarActivo(IDS.ugo, IDS.ugo, false)).toMatchObject(SIN_PERMISO);
    expect(await cambiarActivo(IDS.mara, IDS.mara, false)).toMatchObject({
      estado: 409,
      cuerpo: { message: 'No puedes desactivarte a ti mismo' },
    });
    expect((await membresia(IDS.empresaM, IDS.mara)).activa).toBe(true);
  });

  it('ejemplo 8: no se puede desactivar a alguien de otra empresa', async () => {
    expect(await cambiarActivo(IDS.mara, IDS.nora, false)).toMatchObject({
      estado: 404,
      cuerpo: { message: 'Esa persona no es miembro de esta empresa' },
    });
    expect((await membresia(IDS.empresaN, IDS.nora)).activa).toBe(true);
  });

  it('un Vendedor no puede desactivar a nadie', async () => {
    expect(await cambiarActivo(IDS.vera, IDS.leo, false)).toMatchObject(SIN_PERMISO);
  });
});
