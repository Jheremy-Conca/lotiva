// Clientes por HTTP, con PostgreSQL real. Permisos según la tabla aprobada (paso 2).
import { clienteSchema, respuestaClientesSchema } from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa P: Pía (Administradora), Raúl (Encargado), Sol (Vendedora), Tito (Solo lectura).
// Empresa Q: Quique (Administrador). Sol también es Vendedora en Q, pero trabaja en P.
const IDS = {
  empresaP: '00000000-0000-4000-8000-0000000005e1',
  empresaQ: '00000000-0000-4000-8000-0000000005e2',
  pia: '00000000-0000-4000-8000-0000000005a1',
  raul: '00000000-0000-4000-8000-0000000005b1',
  sol: '00000000-0000-4000-8000-0000000005c1',
  tito: '00000000-0000-4000-8000-0000000005d1',
  quique: '00000000-0000-4000-8000-0000000005f1',
} as const;

// RUC y DNI ficticios con formato válido.
const RUC_1 = '20600000005';
const RUC_2 = '20600000013';
const RUC_3 = '20123456786';
const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };

let admin: PrismaClient;
let prueba: AppPrueba;

const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

function crear(quien: string, datos: object) {
  return pedir('/clientes', { usuario: quien, metodo: 'POST', cuerpo: datos });
}

async function crearOk(quien: string, datos: object) {
  const respuesta = await crear(quien, datos);
  expect(respuesta.estado, JSON.stringify(respuesta.cuerpo)).toBe(201);
  return clienteSchema.parse(respuesta.cuerpo);
}

async function listar(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/clientes${consulta}`, { usuario: quien });
  expect(estado).toBe(200);
  return respuestaClientesSchema.parse(cuerpo);
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999999951',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999999952',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.pia, correo: 'pia.clientes@ejemplo.test', nombre: 'Pía Prueba' },
      { id: IDS.raul, correo: 'raul.clientes@ejemplo.test', nombre: 'Raúl Prueba' },
      {
        id: IDS.sol,
        correo: 'sol.clientes@ejemplo.test',
        nombre: 'Sol Prueba',
        empresaActivaId: IDS.empresaP,
      },
      { id: IDS.tito, correo: 'tito.clientes@ejemplo.test', nombre: 'Tito Prueba' },
      { id: IDS.quique, correo: 'quique.clientes@ejemplo.test', nombre: 'Quique Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.pia, rolId: rolesP.administrador },
      { empresaId: IDS.empresaP, usuarioId: IDS.raul, rolId: rolesP.encargado },
      { empresaId: IDS.empresaP, usuarioId: IDS.sol, rolId: rolesP.vendedor },
      { empresaId: IDS.empresaP, usuarioId: IDS.tito, rolId: rolesP.solo_lectura },
      { empresaId: IDS.empresaQ, usuarioId: IDS.quique, rolId: rolesQ.administrador },
      { empresaId: IDS.empresaQ, usuarioId: IDS.sol, rolId: rolesQ.vendedor },
    ],
  });
  prueba = await iniciarAppPrueba();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('permisos (tabla aprobada)', () => {
  it('Solo lectura ve clientes pero no los crea ni edita', async () => {
    expect((await listar(IDS.tito)).total).toBeGreaterThanOrEqual(0);
    expect(
      await crear(IDS.tito, { tipoDocumento: 'dni', numeroDocumento: '40000001', nombre: 'X' }),
    ).toMatchObject(SIN_PERMISO);
  });

  it('Vendedor, Encargado y Administrador crean clientes', async () => {
    await crearOk(IDS.sol, { tipoDocumento: 'dni', numeroDocumento: '40000002', nombre: 'De Sol' });
    await crearOk(IDS.raul, {
      tipoDocumento: 'dni',
      numeroDocumento: '40000003',
      nombre: 'De Raúl',
    });
    await crearOk(IDS.pia, { tipoDocumento: 'dni', numeroDocumento: '40000004', nombre: 'De Pía' });
  });

  it('sin sesión no hay acceso', async () => {
    expect((await pedir('/clientes')).estado).toBe(401);
  });
});

describe('crear y editar', () => {
  it('guarda datos, contactos y vendedor, y lo registra en la auditoría', async () => {
    const cliente = await crearOk(IDS.sol, {
      tipoDocumento: 'ruc',
      numeroDocumento: RUC_1,
      nombre: 'Laboratorio Ficticio S.A.C.',
      direccion: 'Av. Ficticia 456, Lima',
      vendedorId: IDS.sol,
      notas: 'Paga a 30 días',
      contactos: [
        { nombre: 'Ana Compras', telefono: '+51 900 000 001', correo: 'ana@cliente.test' },
        { nombre: 'Beto Almacén' },
      ],
    });
    expect(cliente).toMatchObject({
      numeroDocumento: RUC_1,
      vendedor: { id: IDS.sol, nombre: 'Sol Prueba' },
      activo: true,
      contactos: [
        { nombre: 'Ana Compras', telefono: '+51 900 000 001', correo: 'ana@cliente.test' },
        { nombre: 'Beto Almacén', telefono: null, correo: null },
      ],
    });
    const registro = await admin.auditoria.findFirstOrThrow({ where: { entidadId: cliente.id } });
    expect(registro).toMatchObject({
      empresaId: IDS.empresaP,
      usuarioId: IDS.sol,
      accion: 'crear_cliente',
      valorNuevo: { documento: `RUC ${RUC_1}`, vendedor: 'Sol Prueba' },
    });
  });

  it('rechaza un RUC con dígito verificador equivocado', async () => {
    const { estado, cuerpo } = await crear(IDS.sol, {
      tipoDocumento: 'ruc',
      numeroDocumento: '20600000006',
      nombre: 'Mal RUC',
    });
    expect(estado).toBe(400);
    expect(cuerpo).toMatchObject({ message: ['RUC no válido: revisa los dígitos'] });
  });

  it('el documento no se repite en la empresa: responde con el cliente que ya existe', async () => {
    const original = await crearOk(IDS.pia, {
      tipoDocumento: 'ruc',
      numeroDocumento: RUC_2,
      nombre: 'Original',
    });
    const repetido = await crear(IDS.sol, {
      tipoDocumento: 'ruc',
      numeroDocumento: RUC_2,
      nombre: 'Copia',
    });
    expect(repetido).toMatchObject({
      estado: 409,
      cuerpo: {
        message: 'Ya hay un cliente con ese documento en esta empresa',
        clienteId: original.id,
      },
    });
  });

  it('el mismo RUC sí puede ser cliente de otra empresa', async () => {
    await crearOk(IDS.quique, { tipoDocumento: 'ruc', numeroDocumento: RUC_2, nombre: 'En Q' });
  });

  it('si dos personas registran el mismo documento a la vez, solo se guarda uno', async () => {
    const respuestas = await Promise.all(
      [IDS.pia, IDS.raul, IDS.sol, IDS.pia, IDS.raul].map((quien) =>
        crear(quien, { tipoDocumento: 'ruc', numeroDocumento: RUC_3, nombre: 'Simultáneo' }),
      ),
    );
    expect(respuestas.map((r) => r.estado).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(
      await admin.cliente.count({ where: { empresaId: IDS.empresaP, numeroDocumento: RUC_3 } }),
    ).toBe(1);
  });

  it('el vendedor debe ser miembro activo de la misma empresa', async () => {
    const { estado, cuerpo } = await crear(IDS.pia, {
      tipoDocumento: 'dni',
      numeroDocumento: '40000010',
      nombre: 'Con vendedor de otra empresa',
      vendedorId: IDS.quique,
    });
    expect(estado).toBe(400);
    expect(cuerpo).toMatchObject({
      message: 'El vendedor elegido no es miembro activo de esta empresa',
    });
  });

  it('editar reemplaza los contactos y la auditoría guarda solo lo que cambió', async () => {
    const cliente = await crearOk(IDS.sol, {
      tipoDocumento: 'dni',
      numeroDocumento: '40000020',
      nombre: 'Para editar',
      contactos: [{ nombre: 'Viejo' }],
    });
    const { estado, cuerpo } = await pedir(`/clientes/${cliente.id}`, {
      usuario: IDS.raul,
      metodo: 'PUT',
      cuerpo: {
        tipoDocumento: 'dni',
        numeroDocumento: '40000020',
        nombre: 'Para editar',
        vendedorId: IDS.sol,
        contactos: [{ nombre: 'Nuevo', correo: 'nuevo@cliente.test' }],
      },
    });
    expect(estado).toBe(200);
    expect(clienteSchema.parse(cuerpo).contactos).toMatchObject([
      { nombre: 'Nuevo', correo: 'nuevo@cliente.test' },
    ]);
    expect(await admin.clienteContacto.count({ where: { clienteId: cliente.id } })).toBe(1);
    const registro = await admin.auditoria.findFirstOrThrow({
      where: { entidadId: cliente.id, accion: 'editar_cliente' },
    });
    expect(registro.valorAnterior).toEqual({ vendedor: null, contactos: 'Viejo' });
    expect(registro.valorNuevo).toEqual({
      vendedor: 'Sol Prueba',
      contactos: 'Nuevo · nuevo@cliente.test',
    });
  });

  it('cambiar el documento a uno que ya existe responde 409', async () => {
    const cliente = await crearOk(IDS.pia, {
      tipoDocumento: 'dni',
      numeroDocumento: '40000030',
      nombre: 'Cambia documento',
    });
    const { estado } = await pedir(`/clientes/${cliente.id}`, {
      usuario: IDS.pia,
      metodo: 'PUT',
      cuerpo: { tipoDocumento: 'ruc', numeroDocumento: RUC_1, nombre: 'Cambia documento' },
    });
    expect(estado).toBe(409);
  });
});

describe('listado', () => {
  it('busca por nombre o por el inicio del documento', async () => {
    expect(
      (await listar(IDS.tito, '?busqueda=laboratorio')).elementos.map((c) => c.numeroDocumento),
    ).toEqual([RUC_1]);
    expect(
      (await listar(IDS.tito, '?busqueda=2060000000')).elementos.map((c) => c.numeroDocumento),
    ).toEqual([RUC_1]);
  });

  it('filtra por vendedor', async () => {
    const lista = await listar(IDS.tito, `?vendedorId=${IDS.sol}`);
    expect(lista.elementos.every((c) => c.vendedor?.id === IDS.sol)).toBe(true);
    expect(lista.total).toBeGreaterThanOrEqual(2);
  });

  it('desactivar lo saca de la lista de activos, con su registro', async () => {
    const cliente = await crearOk(IDS.sol, {
      tipoDocumento: 'dni',
      numeroDocumento: '40000040',
      nombre: 'Para desactivar',
    });
    const { estado } = await pedir(`/clientes/${cliente.id}/activo`, {
      usuario: IDS.sol,
      metodo: 'PUT',
      cuerpo: { activo: false },
    });
    expect(estado).toBe(200);
    expect((await listar(IDS.tito, '?busqueda=Para%20desactivar')).total).toBe(0);
    expect(
      (await listar(IDS.tito, '?busqueda=Para%20desactivar&estado=desactivados')).elementos,
    ).toMatchObject([{ id: cliente.id, activo: false }]);
    expect(
      await admin.auditoria.findFirstOrThrow({
        where: { entidadId: cliente.id, accion: 'desactivar' },
      }),
    ).toMatchObject({ valorAnterior: { activo: true }, valorNuevo: { activo: false } });
  });
});

describe('una empresa no ve ni cambia clientes de otra', () => {
  it('Q no ve en su lista los clientes de P', async () => {
    const lista = await listar(IDS.quique, '?estado=todos');
    expect(lista.elementos.map((c) => c.nombre)).toEqual(['En Q']);
  });

  it('Q no puede abrir, editar ni desactivar un cliente de P', async () => {
    const deP = await admin.cliente.findFirstOrThrow({ where: { empresaId: IDS.empresaP } });
    expect((await pedir(`/clientes/${deP.id}`, { usuario: IDS.quique })).estado).toBe(404);
    expect(
      (
        await pedir(`/clientes/${deP.id}`, {
          usuario: IDS.quique,
          metodo: 'PUT',
          cuerpo: { tipoDocumento: 'dni', numeroDocumento: '40000099', nombre: 'Robado' },
        })
      ).estado,
    ).toBe(404);
    expect(
      (
        await pedir(`/clientes/${deP.id}/activo`, {
          usuario: IDS.quique,
          metodo: 'PUT',
          cuerpo: { activo: false },
        })
      ).estado,
    ).toBe(404);
    expect(await admin.cliente.findUniqueOrThrow({ where: { id: deP.id } })).toMatchObject({
      nombre: deP.nombre,
      activo: deP.activo,
    });
  });

  it('en la base (RLS): sin filtrar por empresa, P solo ve lo suyo y no puede escribir en Q', async () => {
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const contexto = { empresaId: IDS.empresaP, usuarioId: IDS.pia };
      const [clientes, contactos] = await bd.enEmpresa(contexto, (tx) =>
        Promise.all([tx.cliente.findMany(), tx.clienteContacto.findMany()]),
      );
      expect(new Set(clientes.map((c) => c.empresaId))).toEqual(new Set([IDS.empresaP]));
      expect(new Set(contactos.map((c) => c.empresaId))).toEqual(new Set([IDS.empresaP]));

      await expect(
        bd.enEmpresa(contexto, (tx) =>
          tx.cliente.create({
            data: {
              empresaId: IDS.empresaQ,
              tipoDocumento: 'dni',
              numeroDocumento: '40000098',
              nombre: 'Intruso',
            },
          }),
        ),
      ).rejects.toThrow(/row-level security/i);

      const deQ = await admin.cliente.findFirstOrThrow({ where: { empresaId: IDS.empresaQ } });
      const cambiados = await bd.enEmpresa(contexto, (tx) =>
        tx.cliente.updateMany({ where: { id: deQ.id }, data: { nombre: 'Cambiado' } }),
      );
      expect(cambiados.count).toBe(0);
    } finally {
      await bd.onModuleDestroy();
    }
  });

  it('la lista de vendedores es solo de la empresa activa', async () => {
    const { cuerpo } = await pedir('/clientes/vendedores', { usuario: IDS.tito });
    expect((cuerpo as { id: string }[]).map((p) => p.id).sort()).toEqual(
      [IDS.pia, IDS.raul, IDS.sol, IDS.tito].sort(),
    );
  });
});
