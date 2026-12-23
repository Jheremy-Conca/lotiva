// Sesión e invitaciones, de punta a punta por HTTP, con PostgreSQL real.
import { PERMISOS, respuestaSesionSchema } from '@lotiva/shared';
import { generateKeyPair } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

// Empresa X: Carla (Administradora) y Dino (Vendedor).
// Empresa Y: Eva (Administradora) y Carla (Vendedora).
const IDS = {
  empresaX: '00000000-0000-4000-8000-0000000000e1',
  empresaY: '00000000-0000-4000-8000-0000000000e2',
  carla: '00000000-0000-4000-8000-0000000000c1',
  dino: '00000000-0000-4000-8000-0000000000d1',
  eva: '00000000-0000-4000-8000-0000000000f1',
  sinRegistro: '00000000-0000-4000-8000-0000000000ff',
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;

const firmar: AppPrueba['firmar'] = (...args) => prueba.firmar(...args);
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

async function sesionDe(usuario: string) {
  const { estado, cuerpo } = await pedir('/sesion', { usuario });
  expect(estado).toBe(200);
  return respuestaSesionSchema.parse(cuerpo);
}

async function cargarDatos(): Promise<void> {
  const rolesX = await crearEmpresaConRoles(admin, {
    id: IDS.empresaX,
    ruc: '20999999911',
    razonSocial: 'Empresa Prueba X S.A.C.',
  });
  const rolesY = await crearEmpresaConRoles(admin, {
    id: IDS.empresaY,
    ruc: '20999999912',
    razonSocial: 'Empresa Prueba Y S.A.C.',
  });

  await admin.usuario.createMany({
    data: [
      {
        id: IDS.carla,
        correo: 'carla@ejemplo.test',
        nombre: 'Carla Prueba',
        empresaActivaId: IDS.empresaX,
      },
      { id: IDS.dino, correo: 'dino@ejemplo.test', nombre: 'Dino Prueba' },
      {
        id: IDS.eva,
        correo: 'eva@ejemplo.test',
        nombre: 'Eva Prueba',
        empresaActivaId: IDS.empresaY,
      },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaX, usuarioId: IDS.carla, rolId: rolesX.administrador },
      { empresaId: IDS.empresaX, usuarioId: IDS.dino, rolId: rolesX.vendedor },
      { empresaId: IDS.empresaY, usuarioId: IDS.eva, rolId: rolesY.administrador },
      { empresaId: IDS.empresaY, usuarioId: IDS.carla, rolId: rolesY.vendedor },
    ],
  });
}

beforeAll(async () => {
  admin = clienteAdmin();
  await cargarDatos();
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

beforeEach(() => {
  prueba.proveedor.invitados = [];
  prueba.proveedor.eliminados = [];
  prueba.proveedor.respuesta = null;
});

describe('validación del token', () => {
  it('/salud responde sin sesión', async () => {
    expect((await pedir('/salud')).estado).toBe(200);
  });

  it('sin token se rechaza', async () => {
    const { estado, cuerpo } = await pedir('/sesion');
    expect(estado).toBe(401);
    expect(cuerpo).toMatchObject({ message: 'Inicia sesión para continuar' });
  });

  it('un token firmado con otra clave se rechaza', async () => {
    const otra = await generateKeyPair('ES256');
    const token = await firmar(IDS.carla, { clave: otra.privateKey });
    expect(await pedir('/sesion', { token })).toMatchObject({
      estado: 401,
      cuerpo: { message: 'Sesión no válida' },
    });
  });

  it('un token vencido se rechaza', async () => {
    const token = await firmar(IDS.carla, { vence: '-1m' });
    expect(await pedir('/sesion', { token })).toMatchObject({
      estado: 401,
      cuerpo: { message: 'La sesión venció. Vuelve a iniciar sesión' },
    });
  });

  it('un token de otro emisor se rechaza', async () => {
    const token = await firmar(IDS.carla, { emisor: 'http://otro.prueba/auth/v1' });
    expect((await pedir('/sesion', { token })).estado).toBe(401);
  });

  it('un token alterado se rechaza', async () => {
    // Se toma el token de Dino y se cambia el usuario por el de Carla, sin volver a firmar.
    const [cabecera = '', datos = '', firma = ''] = (await firmar(IDS.dino)).split('.');
    const original = JSON.parse(Buffer.from(datos, 'base64url').toString()) as object;
    const alterado = Buffer.from(JSON.stringify({ ...original, sub: IDS.carla })).toString(
      'base64url',
    );
    expect((await pedir('/sesion', { token: `${cabecera}.${alterado}.${firma}` })).estado).toBe(
      401,
    );
  });

  it('una cuenta válida que no está registrada en el sistema no entra', async () => {
    expect(await pedir('/sesion', { usuario: IDS.sinRegistro })).toMatchObject({
      estado: 403,
      cuerpo: { message: 'Tu cuenta no está registrada en el sistema' },
    });
  });
});

describe('GET /sesion', () => {
  it('muestra las empresas de la persona, la activa, su rol y sus permisos', async () => {
    const sesion = await sesionDe(IDS.carla);
    expect(sesion.usuario).toEqual({
      id: IDS.carla,
      nombre: 'Carla Prueba',
      correo: 'carla@ejemplo.test',
    });
    expect(sesion.empresas.map((e) => e.id)).toEqual([IDS.empresaX, IDS.empresaY]);
    expect(sesion.empresaActiva).toMatchObject({
      id: IDS.empresaX,
      rol: { codigo: 'administrador' },
    });
    expect(sesion.permisos).toEqual([...PERMISOS]);
  });

  it('si la persona está en una sola empresa, esa queda activa', async () => {
    const sesion = await sesionDe(IDS.dino);
    expect(sesion.empresas.map((e) => e.id)).toEqual([IDS.empresaX]);
    expect(sesion.empresaActiva).toMatchObject({ id: IDS.empresaX, rol: { codigo: 'vendedor' } });
    expect(sesion.permisos).toEqual(['empresa.ver', 'clientes.ver', 'clientes.editar']);
  });
});

describe('PUT /sesion/empresa-activa', () => {
  it('cambia a otra empresa donde la persona es miembro, con el rol que tiene allí', async () => {
    const { estado, cuerpo } = await pedir('/sesion/empresa-activa', {
      usuario: IDS.carla,
      metodo: 'PUT',
      cuerpo: { empresaId: IDS.empresaY },
    });
    expect(estado).toBe(200);
    const sesion = respuestaSesionSchema.parse(cuerpo);
    expect(sesion.empresaActiva).toMatchObject({ id: IDS.empresaY, rol: { codigo: 'vendedor' } });
    expect(sesion.permisos).toEqual(['empresa.ver', 'clientes.ver', 'clientes.editar']);
    // La elección queda guardada en el servidor.
    expect((await sesionDe(IDS.carla)).empresaActiva?.id).toBe(IDS.empresaY);

    await pedir('/sesion/empresa-activa', {
      usuario: IDS.carla,
      metodo: 'PUT',
      cuerpo: { empresaId: IDS.empresaX },
    });
  });

  it('rechaza una empresa donde la persona no es miembro', async () => {
    expect(
      await pedir('/sesion/empresa-activa', {
        usuario: IDS.dino,
        metodo: 'PUT',
        cuerpo: { empresaId: IDS.empresaY },
      }),
    ).toMatchObject({ estado: 403, cuerpo: { message: 'No eres miembro de esa empresa' } });
    const guardado = await admin.usuario.findUniqueOrThrow({ where: { id: IDS.dino } });
    expect(guardado.empresaActivaId).toBeNull();
  });

  it('rechaza un id de empresa mal escrito', async () => {
    const { estado } = await pedir('/sesion/empresa-activa', {
      usuario: IDS.carla,
      metodo: 'PUT',
      cuerpo: { empresaId: 'no-es-un-id' },
    });
    expect(estado).toBe(400);
  });
});

describe('POST /invitaciones', () => {
  const invitacion = {
    correo: 'Nuevo@Ejemplo.test',
    nombre: 'Nuevo Prueba',
    rolCodigo: 'vendedor',
  };

  it('un Vendedor no puede invitar', async () => {
    expect(
      await pedir('/invitaciones', { usuario: IDS.dino, metodo: 'POST', cuerpo: invitacion }),
    ).toMatchObject({ estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } });
    expect(prueba.proveedor.invitados).toEqual([]);
  });

  it('un Administrador invita a una persona nueva y queda en la auditoría', async () => {
    const { estado, cuerpo } = await pedir('/invitaciones', {
      usuario: IDS.carla,
      metodo: 'POST',
      // La empresa enviada por el navegador se ignora: vale la de la sesión.
      cuerpo: { ...invitacion, empresaId: IDS.empresaY },
    });
    expect(estado).toBe(201);
    expect(cuerpo).toMatchObject({ cuentaNueva: true });
    expect(prueba.proveedor.invitados).toEqual(['nuevo@ejemplo.test']);

    const { usuarioId } = cuerpo as { usuarioId: string };
    const usuario = await admin.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      include: { membresias: { include: { rol: true } } },
    });
    expect(usuario).toMatchObject({ correo: 'nuevo@ejemplo.test', empresaActivaId: IDS.empresaX });
    expect(usuario.membresias).toHaveLength(1);
    expect(usuario.membresias[0]).toMatchObject({
      empresaId: IDS.empresaX,
      rol: { codigo: 'vendedor' },
    });

    const membresiaId = usuario.membresias[0]?.id ?? '';
    const registro = await admin.auditoria.findFirstOrThrow({
      where: { accion: 'invitar', entidadId: membresiaId },
    });
    expect(registro).toMatchObject({
      empresaId: IDS.empresaX,
      usuarioId: IDS.carla,
      entidad: 'membresia',
      valorAnterior: null,
      valorNuevo: { usuarioId, correo: 'nuevo@ejemplo.test', rol: 'vendedor', activa: true },
    });

    // La persona invitada ya puede entrar a la empresa X.
    expect((await sesionDe(usuarioId)).empresaActiva?.id).toBe(IDS.empresaX);
  });

  it('no invita a quien ya es miembro de la empresa', async () => {
    expect(
      await pedir('/invitaciones', {
        usuario: IDS.carla,
        metodo: 'POST',
        cuerpo: { ...invitacion, correo: 'dino@ejemplo.test' },
      }),
    ).toMatchObject({
      estado: 409,
      cuerpo: { message: 'Esa persona ya es miembro de esta empresa' },
    });
    expect(prueba.proveedor.invitados).toEqual([]);
  });

  it('a quien ya tiene cuenta en otra empresa solo lo agrega, sin crear otra cuenta', async () => {
    const { estado, cuerpo } = await pedir('/invitaciones', {
      usuario: IDS.eva,
      metodo: 'POST',
      cuerpo: { correo: 'dino@ejemplo.test', nombre: 'Dino', rolCodigo: 'encargado' },
    });
    expect(estado).toBe(201);
    expect(cuerpo).toEqual({ usuarioId: IDS.dino, cuentaNueva: false });
    expect(prueba.proveedor.invitados).toEqual([]);
    expect((await sesionDe(IDS.dino)).empresas.map((e) => e.id)).toEqual([
      IDS.empresaX,
      IDS.empresaY,
    ]);
  });

  it('lo que se registra en la empresa Y no aparece en la auditoría de la X', async () => {
    const bd = prueba.app.get(BaseDatosService);
    const enX = await bd.enEmpresa({ empresaId: IDS.empresaX, usuarioId: IDS.carla }, (tx) =>
      tx.auditoria.findMany({ where: { accion: 'invitar' } }),
    );
    expect(enX.length).toBeGreaterThan(0);
    expect(enX.every((registro) => registro.empresaId === IDS.empresaX)).toBe(true);
  });

  it('rechaza un rol que no existe en la empresa', async () => {
    expect(
      await pedir('/invitaciones', {
        usuario: IDS.carla,
        metodo: 'POST',
        cuerpo: { ...invitacion, correo: 'otro@ejemplo.test', rolCodigo: 'gerente' },
      }),
    ).toMatchObject({ estado: 404, cuerpo: { message: 'Ese rol no existe en esta empresa' } });
    expect(prueba.proveedor.invitados).toEqual([]);
  });

  it('rechaza datos incompletos con el motivo', async () => {
    expect(
      await pedir('/invitaciones', {
        usuario: IDS.carla,
        metodo: 'POST',
        cuerpo: { correo: 'mal', nombre: '', rolCodigo: 'vendedor' },
      }),
    ).toMatchObject({
      estado: 400,
      cuerpo: { message: ['Correo no válido', 'Escribe el nombre'] },
    });
  });

  it('avisa si el correo tiene cuenta de acceso pero no está registrado en el sistema', async () => {
    prueba.proveedor.respuesta = () => 'correo_ya_registrado';
    const { estado } = await pedir('/invitaciones', {
      usuario: IDS.carla,
      metodo: 'POST',
      cuerpo: { ...invitacion, correo: 'suelto@ejemplo.test' },
    });
    expect(estado).toBe(409);
  });

  it('si falla el registro, deshace la cuenta recién creada', async () => {
    // El proveedor devuelve un id que ya existe: el registro choca y se deshace.
    prueba.proveedor.respuesta = () => ({ usuarioId: IDS.eva });
    const { estado } = await pedir('/invitaciones', {
      usuario: IDS.carla,
      metodo: 'POST',
      cuerpo: { ...invitacion, correo: 'choque@ejemplo.test' },
    });
    expect(estado).toBe(409);
    expect(prueba.proveedor.eliminados).toEqual([IDS.eva]);
    expect(await admin.usuario.findUnique({ where: { correo: 'choque@ejemplo.test' } })).toBeNull();
  });
});
