import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { IDS, cargarDatos, clienteAdmin } from './datos.js';
import { urlAdminPruebas, urlApiPruebas } from './entorno.js';

// Motivos esperados de rechazo, para no confundirlos con otros errores.
const POR_RLS = /row-level security/i;
const SIN_PERMISO = /permission denied/i;

const sesionAnaEnA = { empresaId: IDS.empresaA, usuarioId: IDS.ana };

let admin: PrismaClient;
let bd: BaseDatosService;
let roles: { rolA: string; rolB: string };

beforeAll(async () => {
  admin = clienteAdmin();
  roles = await cargarDatos(admin);
  bd = new BaseDatosService(urlApiPruebas);
});

afterAll(async () => {
  await bd.onModuleDestroy();
  await admin.$disconnect();
});

describe('conexión de la API', () => {
  it('no puede saltarse RLS: no es superusuario, no tiene BYPASSRLS ni es dueña de tablas', async () => {
    await expect(bd.verificarConexion()).resolves.toBeUndefined();
  });

  it('la verificación rechaza una conexión de administrador', async () => {
    const conAdmin = new BaseDatosService(urlAdminPruebas);
    try {
      await expect(conAdmin.verificarConexion()).rejects.toThrow('puede saltarse RLS');
    } finally {
      await conAdmin.onModuleDestroy();
    }
  });

  it('sin empresa ni usuario fijados, la base no devuelve ninguna fila', async () => {
    const cliente = new pg.Client({ connectionString: urlApiPruebas });
    await cliente.connect();
    try {
      for (const tabla of [
        'empresas',
        'usuarios',
        'roles',
        'rol_permisos',
        'membresias',
        'auditoria',
        'clientes',
        'cliente_contactos',
        'numeraciones',
        'categorias',
        'productos',
        'presentaciones',
        'importaciones',
        'almacenes',
        'proveedores',
        'ordenes_compra',
        'orden_compra_lineas',
        'lotes',
        'existencias',
        'costos_productos',
        'movimientos',
        'recepciones',
        'recepcion_lineas',
        'ajustes',
        'ajuste_lineas',
        'transferencias',
        'transferencia_lineas',
        'fraccionamientos',
        'pedidos',
        'pedido_lineas',
      ]) {
        const { rows } = await cliente.query<{ total: string }>(
          `SELECT count(*) AS total FROM lotiva.${tabla}`,
        );
        expect(rows[0]?.total, tabla).toBe('0');
      }
    } finally {
      await cliente.end();
    }
  });

  it('rechaza un id de empresa que no es UUID', async () => {
    await expect(
      bd.enEmpresa({ empresaId: "x' OR true --", usuarioId: IDS.ana }, (tx) => tx.rol.findMany()),
    ).rejects.toThrow(/uuid/i);
  });
});

describe('una empresa no ve datos de otra', () => {
  it('la empresa A solo ve sus roles, aunque la consulta no filtre por empresa', async () => {
    const lista = await bd.enEmpresa(sesionAnaEnA, (tx) => tx.rol.findMany());
    expect(lista.map((rol) => rol.empresaId)).toEqual([IDS.empresaA]);
  });

  it('la empresa A no ve permisos, membresías ni auditoría de la B', async () => {
    const [permisos, membresias, auditoria] = await bd.enEmpresa(sesionAnaEnA, (tx) =>
      Promise.all([
        tx.rolPermiso.findMany({ where: { empresaId: IDS.empresaB } }),
        tx.membresia.findMany({ where: { empresaId: IDS.empresaB } }),
        tx.auditoria.findMany({ where: { empresaId: IDS.empresaB } }),
      ]),
    );
    expect(permisos).toEqual([]);
    expect(membresias).toEqual([]);
    expect(auditoria).toEqual([]);
  });

  it('en la empresa A no aparecen usuarios que solo están en la B', async () => {
    const usuarios = await bd.enEmpresa(sesionAnaEnA, (tx) => tx.usuario.findMany());
    expect(usuarios.map((usuario) => usuario.id)).toEqual([IDS.ana]);
  });

  it('una persona ve solo las empresas donde es miembro (para elegir empresa)', async () => {
    const empresas = await bd.comoUsuario(IDS.ana, (tx) =>
      tx.empresa.findMany({ orderBy: { ruc: 'asc' } }),
    );
    expect(empresas.map((empresa) => empresa.id)).toEqual([IDS.empresaA, IDS.empresaC]);
  });
});

describe('una empresa no cambia datos de otra', () => {
  it('la empresa A no puede crear un rol en la B', async () => {
    await expect(
      bd.enEmpresa(sesionAnaEnA, (tx) =>
        tx.rol.create({ data: { empresaId: IDS.empresaB, codigo: 'intruso', nombre: 'Intruso' } }),
      ),
    ).rejects.toThrow(POR_RLS);
  });

  it('la empresa A no puede modificar los roles ni los datos de la B', async () => {
    const [rolesCambiados, empresasCambiadas] = await bd.enEmpresa(sesionAnaEnA, (tx) =>
      Promise.all([
        tx.rol.updateMany({ where: { empresaId: IDS.empresaB }, data: { nombre: 'Cambiado' } }),
        tx.empresa.updateMany({ where: { id: IDS.empresaB }, data: { razonSocial: 'Cambiada' } }),
      ]),
    );
    expect(rolesCambiados.count).toBe(0);
    expect(empresasCambiadas.count).toBe(0);
    const rolB = await admin.rol.findUniqueOrThrow({ where: { id: roles.rolB } });
    expect(rolB.nombre).toBe('Vendedor');
  });

  it('la empresa A no puede quitar permisos a un rol de la B', async () => {
    const borrados = await bd.enEmpresa(sesionAnaEnA, (tx) =>
      tx.rolPermiso.deleteMany({ where: { empresaId: IDS.empresaB } }),
    );
    expect(borrados.count).toBe(0);
    expect(await admin.rolPermiso.count({ where: { empresaId: IDS.empresaB } })).toBe(1);
  });

  it('la empresa A no puede agregar un miembro a la B', async () => {
    await expect(
      bd.enEmpresa(sesionAnaEnA, (tx) =>
        tx.membresia.create({
          data: { empresaId: IDS.empresaB, usuarioId: IDS.ana, rolId: roles.rolB },
        }),
      ),
    ).rejects.toThrow(POR_RLS);
  });

  it('una membresía no puede usar un rol de otra empresa', async () => {
    await expect(
      admin.membresia.create({
        data: { empresaId: IDS.empresaC, usuarioId: IDS.beto, rolId: roles.rolA },
      }),
    ).rejects.toThrow(/foreign key/i);
  });
});

describe('auditoría', () => {
  it('no se puede modificar', async () => {
    await expect(
      bd.enEmpresa(sesionAnaEnA, (tx) => tx.auditoria.updateMany({ data: { accion: 'otra' } })),
    ).rejects.toThrow(SIN_PERMISO);
  });

  it('no se puede borrar', async () => {
    await expect(bd.enEmpresa(sesionAnaEnA, (tx) => tx.auditoria.deleteMany())).rejects.toThrow(
      SIN_PERMISO,
    );
  });

  it('no se puede registrar a nombre de otra persona', async () => {
    await expect(
      bd.enEmpresa(sesionAnaEnA, (tx) =>
        tx.auditoria.create({
          data: {
            empresaId: IDS.empresaA,
            usuarioId: IDS.beto,
            entidad: 'rol',
            entidadId: roles.rolA,
            accion: 'editar',
          },
        }),
      ),
    ).rejects.toThrow(POR_RLS);
  });

  it('sí se registra un cambio propio en la empresa actual', async () => {
    const registro = await bd.enEmpresa(sesionAnaEnA, (tx) =>
      tx.auditoria.create({
        data: {
          empresaId: IDS.empresaA,
          usuarioId: IDS.ana,
          entidad: 'rol',
          entidadId: roles.rolA,
          accion: 'editar',
          valorAnterior: { nombre: 'Vendedor' },
          valorNuevo: { nombre: 'Ventas' },
        },
      }),
    );
    expect(registro.empresaId).toBe(IDS.empresaA);
  });
});
