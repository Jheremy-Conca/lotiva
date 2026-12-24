// Datos de la empresa y logo por HTTP, con PostgreSQL real.
// Ejemplos aprobados por el usuario (tarea 6 del paso 1).
// Supabase Storage se reemplaza por un almacén en memoria.
import {
  datosEmpresaSchema,
  respuestaAuditoriaSchema,
  respuestaSesionSchema,
} from '@lotiva/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa P: Pia (Administradora) y Raúl (Vendedor). Empresa Q: Quique (Administrador).
const IDS = {
  empresaP: '00000000-0000-4000-8000-0000000003e1',
  empresaQ: '00000000-0000-4000-8000-0000000003e2',
  pia: '00000000-0000-4000-8000-0000000003a1',
  raul: '00000000-0000-4000-8000-0000000003b1',
  quique: '00000000-0000-4000-8000-0000000003c1',
} as const;

const SIN_PERMISO = { estado: 403, cuerpo: { message: 'No tienes permiso para esta acción' } };
const DATOS_P = {
  razonSocial: 'Empresa Prueba P S.A.C.',
  nombreComercial: 'Prueba P',
  direccion: 'Av. Prueba 100, Lima',
};

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 5, 6, 7, 8]);
const PDF = new TextEncoder().encode('%PDF-1.7 documento');

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

function subirLogo(quien: string, datos: Uint8Array<ArrayBuffer>, nombre: string, tipo: string) {
  const formulario = new FormData();
  formulario.append('logo', new Blob([datos], { type: tipo }), nombre);
  return pedir('/empresa/logo', { usuario: quien, metodo: 'PUT', formulario });
}

function editar(quien: string, cuerpo: unknown) {
  return pedir('/empresa', { usuario: quien, metodo: 'PUT', cuerpo });
}

async function verEmpresa(quien: string) {
  const { estado, cuerpo } = await pedir('/empresa', { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return datosEmpresaSchema.parse(cuerpo);
}

async function ultimaAuditoria(quien: string) {
  const { cuerpo } = await pedir('/auditoria', { usuario: quien });
  return respuestaAuditoriaSchema.parse(cuerpo).elementos[0];
}

const rutasDe = (empresaId: string) =>
  [...prueba.almacen.archivos.keys()].filter((ruta) => ruta.startsWith(`${empresaId}/`));

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999999941',
    razonSocial: DATOS_P.razonSocial,
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999999942',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.pia, correo: 'pia@ejemplo.test', nombre: 'Pia Prueba' },
      { id: IDS.raul, correo: 'raul@ejemplo.test', nombre: 'Raúl Prueba' },
      { id: IDS.quique, correo: 'quique@ejemplo.test', nombre: 'Quique Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaP, usuarioId: IDS.pia, rolId: rolesP.administrador },
      { empresaId: IDS.empresaP, usuarioId: IDS.raul, rolId: rolesP.vendedor },
      { empresaId: IDS.empresaQ, usuarioId: IDS.quique, rolId: rolesQ.administrador },
    ],
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza con los mismos datos y sin logo.
  await admin.empresa.update({ where: { id: IDS.empresaP }, data: { ...DATOS_P, logoRuta: null } });
  prueba.almacen.archivos.clear();
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('datos de la empresa', () => {
  it('ejemplo 1: el Vendedor ve los datos de su empresa pero no puede editarlos', async () => {
    expect(await verEmpresa(IDS.raul)).toEqual({
      id: IDS.empresaP,
      ruc: '20999999941',
      ...DATOS_P,
      logoId: null,
      vencimientoObligatorio: false,
    });
    expect(await editar(IDS.raul, { ...DATOS_P, nombreComercial: 'Otro' })).toMatchObject(
      SIN_PERMISO,
    );
  });

  it('ejemplo 2: el Administrador cambia el nombre comercial y queda en la auditoría', async () => {
    const { estado, cuerpo } = await editar(IDS.pia, {
      ...DATOS_P,
      nombreComercial: 'Prueba P Norte',
    });
    expect(estado).toBe(200);
    expect(datosEmpresaSchema.parse(cuerpo).nombreComercial).toBe('Prueba P Norte');
    expect(await ultimaAuditoria(IDS.pia)).toMatchObject({
      autor: { id: IDS.pia },
      tipo: 'editar_empresa',
      objetivo: 'Prueba P Norte',
      detalle: ['Nombre comercial: Prueba P → Prueba P Norte'],
    });
    // El nombre nuevo también se ve en la sesión (menú de arriba).
    const sesion = respuestaSesionSchema.parse(
      (await pedir('/sesion', { usuario: IDS.pia })).cuerpo,
    );
    expect(sesion.empresaActiva?.nombreComercial).toBe('Prueba P Norte');
  });

  it('si nada cambia, no agrega nada a la auditoría', async () => {
    const antes = await admin.auditoria.count({ where: { empresaId: IDS.empresaP } });
    expect((await editar(IDS.pia, DATOS_P)).estado).toBe(200);
    expect(await admin.auditoria.count({ where: { empresaId: IDS.empresaP } })).toBe(antes);
  });

  it('ejemplo 3: el RUC no se puede cambiar, ni por la API ni directo en la base', async () => {
    expect(await editar(IDS.pia, { ...DATOS_P, ruc: '20999999999' })).toMatchObject({
      estado: 400,
      cuerpo: { message: ['El RUC no se puede cambiar'] },
    });
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      await expect(
        bd.enEmpresa({ empresaId: IDS.empresaP, usuarioId: IDS.pia }, (tx) =>
          tx.empresa.update({ where: { id: IDS.empresaP }, data: { ruc: '20999999999' } }),
        ),
      ).rejects.toThrow(/permission denied/i);
    } finally {
      await bd.onModuleDestroy();
    }
    expect((await verEmpresa(IDS.pia)).ruc).toBe('20999999941');
  });

  it('ejemplo 7: rechaza una razón social vacía', async () => {
    expect(await editar(IDS.pia, { ...DATOS_P, razonSocial: '  ' })).toMatchObject({
      estado: 400,
      cuerpo: { message: ['Escribe la razón social'] },
    });
  });
});

describe('logo', () => {
  it('ejemplo 5: rechaza un PDF, un archivo de más de 1 MB y un texto renombrado a .png', async () => {
    const NO_IMAGEN = { estado: 400, cuerpo: { message: 'El logo debe ser PNG, JPG o WebP' } };
    expect(await subirLogo(IDS.pia, PDF, 'logo.pdf', 'application/pdf')).toMatchObject(NO_IMAGEN);
    expect(
      await subirLogo(IDS.pia, new TextEncoder().encode('no soy imagen'), 'logo.png', 'image/png'),
    ).toMatchObject(NO_IMAGEN);
    const grande = new Uint8Array(1024 * 1024 + 1);
    grande.set(PNG);
    expect(await subirLogo(IDS.pia, grande, 'logo.png', 'image/png')).toMatchObject({
      estado: 413,
      cuerpo: { message: 'El logo debe pesar como máximo 1 MB' },
    });
    expect(await pedir('/empresa/logo', { usuario: IDS.pia, metodo: 'PUT' })).toMatchObject({
      estado: 400,
      cuerpo: { message: 'Elige un archivo para el logo' },
    });
    expect(prueba.almacen.archivos.size).toBe(0);
  });

  it('ejemplo 5: un PNG válido se guarda en la carpeta de su empresa y se puede ver', async () => {
    const { estado, cuerpo } = await subirLogo(IDS.pia, PNG, 'logo.png', 'image/png');
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    const { logoId } = datosEmpresaSchema.parse(cuerpo);
    expect(rutasDe(IDS.empresaP)).toEqual([`${IDS.empresaP}/${String(logoId)}.png`]);

    // El Vendedor también lo ve (lo necesita el menú de arriba).
    const logo = await pedir('/empresa/logo', { usuario: IDS.raul });
    expect(logo).toMatchObject({ estado: 200, tipo: 'image/png' });
    expect(logo.cuerpo).toEqual(PNG);
    const sesion = respuestaSesionSchema.parse(
      (await pedir('/sesion', { usuario: IDS.raul })).cuerpo,
    );
    expect(sesion.empresaActiva?.logoId).toBe(logoId);
  });

  it('ejemplo 6: reemplazar borra el logo anterior; quitarlo deja la empresa sin logo', async () => {
    await subirLogo(IDS.pia, PNG, 'logo.png', 'image/png');
    const [rutaPng] = rutasDe(IDS.empresaP);

    const reemplazo = await subirLogo(IDS.pia, JPG, 'logo.jpg', 'image/jpeg');
    expect(reemplazo.estado).toBe(200);
    const rutas = rutasDe(IDS.empresaP);
    expect(rutas).toHaveLength(1);
    expect(rutas[0]).not.toBe(rutaPng);
    expect(rutas[0]).toMatch(/\.jpg$/);
    expect(await ultimaAuditoria(IDS.pia)).toMatchObject({
      tipo: 'cambiar_logo',
      detalle: ['Logo: reemplazado'],
    });

    expect(await pedir('/empresa/logo', { usuario: IDS.pia, metodo: 'DELETE' })).toMatchObject({
      estado: 200,
      cuerpo: { logoId: null },
    });
    expect(rutasDe(IDS.empresaP)).toEqual([]);
    expect(await pedir('/empresa/logo', { usuario: IDS.pia })).toMatchObject({
      estado: 404,
      cuerpo: { message: 'Esta empresa no tiene logo' },
    });
    expect(await ultimaAuditoria(IDS.pia)).toMatchObject({
      tipo: 'cambiar_logo',
      detalle: ['Logo: quitado'],
    });
  });

  it('el Vendedor no puede subir ni quitar el logo', async () => {
    expect(await subirLogo(IDS.raul, PNG, 'logo.png', 'image/png')).toMatchObject(SIN_PERMISO);
    expect(await pedir('/empresa/logo', { usuario: IDS.raul, metodo: 'DELETE' })).toMatchObject(
      SIN_PERMISO,
    );
    expect(prueba.almacen.archivos.size).toBe(0);
  });
});

describe('ejemplo 4: aislamiento entre empresas', () => {
  it('el Administrador de P nunca ve ni cambia los datos ni el logo de Q', async () => {
    await subirLogo(IDS.pia, PNG, 'logo.png', 'image/png');
    await editar(IDS.pia, { ...DATOS_P, direccion: 'Calle Nueva 5' });

    expect(await verEmpresa(IDS.quique)).toEqual({
      id: IDS.empresaQ,
      ruc: '20999999942',
      razonSocial: 'Empresa Prueba Q S.A.C.',
      nombreComercial: null,
      direccion: null,
      logoId: null,
      vencimientoObligatorio: false,
    });
    expect(await pedir('/empresa/logo', { usuario: IDS.quique })).toMatchObject({ estado: 404 });
    expect(rutasDe(IDS.empresaQ)).toEqual([]);

    // Directo en la base: con la sesión de P no se puede cambiar la fila de Q.
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const cambiadas = await bd.enEmpresa({ empresaId: IDS.empresaP, usuarioId: IDS.pia }, (tx) =>
        tx.empresa.updateMany({ where: { id: IDS.empresaQ }, data: { direccion: 'Intruso' } }),
      );
      expect(cambiadas.count).toBe(0);
    } finally {
      await bd.onModuleDestroy();
    }
    expect((await verEmpresa(IDS.quique)).direccion).toBeNull();
  });
});
