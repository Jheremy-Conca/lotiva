// Configuración de proformas (paso 3, tarea 3b), con PostgreSQL real.
import { configuracionProformasSchema, respuestaAuditoriaSchema } from '@lotiva/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa P: Pia (Administradora) y Raúl (Vendedor). Empresa Q: Quique (Administrador).
const IDS = {
  empresaP: '00000000-0000-4000-8000-0000000009e1',
  empresaQ: '00000000-0000-4000-8000-0000000009e2',
  pia: '00000000-0000-4000-8000-0000000009a1',
  raul: '00000000-0000-4000-8000-0000000009b1',
  quique: '00000000-0000-4000-8000-0000000009c1',
} as const;

const INICIAL = {
  serie: 'PF01',
  siguienteNumero: 1,
  tasaIgv: '18',
  diasVigencia: 0,
  condicionesPago: [],
  // Textos del PDF (tarea 3f): sin configurar, vacíos.
  textoEncabezado: null,
  textoPie: null,
};

const CAMBIO = {
  serie: 'PF01',
  siguienteNumero: 6028,
  tasaIgv: '18',
  diasVigencia: 7,
  condicionesPago: ['Contado', 'Crédito 30 días'],
  textoEncabezado: null,
  textoPie: null,
};

let admin: PrismaClient;
let prueba: AppPrueba;

const ver = async (quien: string) => {
  const { estado, cuerpo } = await prueba.pedir('/proformas/configuracion', { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return configuracionProformasSchema.parse(cuerpo);
};

const editar = (quien: string, cuerpo: unknown) =>
  prueba.pedir('/proformas/configuracion', { usuario: quien, metodo: 'PUT', cuerpo });

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999999981',
    razonSocial: 'Empresa Prueba P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999999982',
    razonSocial: 'Empresa Prueba Q S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.pia, correo: 'pia.proformas@ejemplo.test', nombre: 'Pia Prueba' },
      { id: IDS.raul, correo: 'raul.proformas@ejemplo.test', nombre: 'Raúl Prueba' },
      { id: IDS.quique, correo: 'quique.proformas@ejemplo.test', nombre: 'Quique Prueba' },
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
  // Cada prueba empieza sin configuración guardada.
  await admin.configuracionProformas.deleteMany({
    where: { empresaId: { in: [IDS.empresaP, IDS.empresaQ] } },
  });
  await admin.numeracion.deleteMany({
    where: { empresaId: { in: [IDS.empresaP, IDS.empresaQ] }, tipo: { startsWith: 'proforma:' } },
  });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('configuración de proformas', () => {
  it('sin configurar, muestra los valores iniciales', async () => {
    expect(await ver(IDS.pia)).toEqual(INICIAL);
  });

  it('el Vendedor la ve pero no puede cambiarla', async () => {
    expect(await ver(IDS.raul)).toEqual(INICIAL);
    expect(await editar(IDS.raul, CAMBIO)).toMatchObject({
      estado: 403,
      cuerpo: { message: 'No tienes permiso para esta acción' },
    });
  });

  it('el Administrador la cambia, para continuar su numeración, y queda en la auditoría', async () => {
    const { estado, cuerpo } = await editar(IDS.pia, CAMBIO);
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(configuracionProformasSchema.parse(cuerpo)).toEqual(CAMBIO);
    expect(await ver(IDS.raul)).toEqual(CAMBIO);

    const auditoria = respuestaAuditoriaSchema.parse(
      (await prueba.pedir('/auditoria', { usuario: IDS.pia })).cuerpo,
    ).elementos[0];
    expect(auditoria).toMatchObject({
      autor: { id: IDS.pia },
      tipo: 'configurar_proformas',
      detalle: [
        'Siguiente número: 1 → 6028',
        'Días de vigencia: 0 → 7',
        'Condiciones de pago: (vacío) → Contado; Crédito 30 días',
      ],
    });
  });

  it('si nada cambia, no agrega nada a la auditoría', async () => {
    expect((await editar(IDS.pia, CAMBIO)).estado).toBe(200);
    const antes = await admin.auditoria.count({ where: { empresaId: IDS.empresaP } });
    expect((await editar(IDS.pia, CAMBIO)).estado).toBe(200);
    expect(await admin.auditoria.count({ where: { empresaId: IDS.empresaP } })).toBe(antes);
  });

  it('cada serie lleva su propio correlativo', async () => {
    await editar(IDS.pia, CAMBIO);
    expect((await editar(IDS.pia, { ...CAMBIO, serie: 'PF02', siguienteNumero: 1 })).estado).toBe(
      200,
    );
    expect((await ver(IDS.pia)).siguienteNumero).toBe(1);
    const filas = await admin.numeracion.findMany({
      where: { empresaId: IDS.empresaP, tipo: { startsWith: 'proforma:' } },
      orderBy: { tipo: 'asc' },
      select: { tipo: true, siguiente: true },
    });
    expect(filas).toEqual([
      { tipo: 'proforma:PF01', siguiente: 6028 },
      { tipo: 'proforma:PF02', siguiente: 1 },
    ]);
  });

  it('rechaza datos no válidos', async () => {
    expect(await editar(IDS.pia, { ...CAMBIO, serie: 'P-1' })).toMatchObject({
      estado: 400,
      cuerpo: { message: ['La serie tiene 4 letras o números, por ejemplo PF01'] },
    });
    expect(await editar(IDS.pia, { ...CAMBIO, tasaIgv: '150' })).toMatchObject({
      estado: 400,
      cuerpo: { message: ['No puede pasar de 100'] },
    });
    expect(await ver(IDS.pia)).toEqual(INICIAL);
  });
});

describe('aislamiento entre empresas', () => {
  it('lo que cambia una empresa no lo ve ni lo cambia la otra', async () => {
    await editar(IDS.pia, CAMBIO);
    expect(await ver(IDS.quique)).toEqual(INICIAL);
    await editar(IDS.quique, { ...CAMBIO, siguienteNumero: 50, diasVigencia: 15 });
    expect(await ver(IDS.pia)).toEqual(CAMBIO);
  });

  it('la conexión de la API no puede leer la configuración de otra empresa (RLS)', async () => {
    await editar(IDS.pia, CAMBIO);
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const filas = await bd.enEmpresa({ empresaId: IDS.empresaQ, usuarioId: IDS.quique }, (tx) =>
        tx.configuracionProformas.findMany({ select: { empresaId: true } }),
      );
      expect(filas).toEqual([]);
    } finally {
      await bd.onModuleDestroy();
    }
  });
});
