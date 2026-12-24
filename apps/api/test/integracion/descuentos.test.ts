// Descuentos por línea con motivo y tope de la empresa (etapa 3b, decisión 0016). Sobre el
// tope, el Encargado o el Administrador lo aprueba antes de emitir; la API y la base lo exigen.
import {
  opcionesVentasSchema,
  pedidoSchema,
  proformaSchema,
  respuestaAuditoriaSchema,
  type Proforma,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaR: id('601'),
  empresaS: id('602'),
  ada: id('611'),
  eli: id('612'),
  vito: id('613'),
  zoe: id('614'),
  principal: id('621'),
  gramos: id('631'),
  frascos: id('632'),
  cliente: id('641'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);

const mensaje = (cuerpo: unknown) => {
  const texto = (cuerpo as { message?: string | string[] }).message;
  return Array.isArray(texto) ? texto.join(' | ') : texto;
};

interface Linea {
  productoId?: string;
  cantidad?: string;
  precio?: string;
  descuento?: string;
  motivoDescuento?: string | null;
}

/** 7 frascos a 12.3456 y 400 g a 2.80; el descuento va en los frascos. */
const datos = (frascos: Linea = {}, gramos: Linea = {}, extra: Record<string, unknown> = {}) => ({
  clienteId: IDS.cliente,
  moneda: 'PEN',
  diasVigencia: 7,
  condicionPago: 'Contado',
  lineas: [
    { productoId: IDS.frascos, cantidad: '7', precio: '12.3456', ...frascos },
    { productoId: IDS.gramos, cantidad: '400', precio: '2.80', ...gramos },
  ],
  ...extra,
});

async function crear(quien: string, cuerpo: unknown): Promise<Proforma> {
  const { estado, cuerpo: respuesta } = await pedir('/proformas', {
    usuario: quien,
    metodo: 'POST',
    cuerpo,
  });
  expect(estado, JSON.stringify(respuesta)).toBe(201);
  return proformaSchema.parse(respuesta);
}

async function editar(quien: string, proforma: Proforma, cuerpo: unknown): Promise<Proforma> {
  const { estado, cuerpo: respuesta } = await pedir(`/proformas/${proforma.id}`, {
    usuario: quien,
    metodo: 'PUT',
    cuerpo,
  });
  expect(estado, JSON.stringify(respuesta)).toBe(200);
  return proformaSchema.parse(respuesta);
}

const emitir = (quien: string, proforma: Proforma) =>
  pedir(`/proformas/${proforma.id}/emitir`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { actualizadoEn: proforma.actualizadoEn },
  });

const aprobar = (quien: string, proforma: Proforma, version = proforma.actualizadoEn) =>
  pedir(`/proformas/${proforma.id}/aprobar-descuento`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { actualizadoEn: version },
  });

async function aprobada(quien: string, proforma: Proforma): Promise<Proforma> {
  const { estado, cuerpo } = await aprobar(quien, proforma);
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return proformaSchema.parse(cuerpo);
}

const DIEZ = { descuento: '10', motivoDescuento: 'Compra por volumen' };

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesR = await crearEmpresaConRoles(admin, {
    id: IDS.empresaR,
    ruc: '20999993011',
    razonSocial: 'Empresa Prueba Descuentos R S.A.C.',
  });
  const rolesS = await crearEmpresaConRoles(admin, {
    id: IDS.empresaS,
    ruc: '20999993012',
    razonSocial: 'Empresa Prueba Descuentos S S.A.C.',
  });
  const personas = [
    [IDS.ada, 'ada', IDS.empresaR, rolesR.administrador],
    [IDS.eli, 'eli', IDS.empresaR, rolesR.encargado],
    [IDS.vito, 'vito', IDS.empresaR, rolesR.vendedor],
    [IDS.zoe, 'zoe', IDS.empresaS, rolesS.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([usuarioId, nombre]) => ({
      id: usuarioId,
      correo: `${nombre}.descuentos@ejemplo.test`,
      nombre: `${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.almacen.create({
    data: { id: IDS.principal, empresaId: IDS.empresaR, nombre: 'Almacén principal' },
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.gramos,
        empresaId: IDS.empresaR,
        codigo: 'P-00001',
        nombre: 'Ácido ficticio',
        unidadBase: 'g',
      },
      {
        id: IDS.frascos,
        empresaId: IDS.empresaR,
        codigo: 'P-00002',
        nombre: 'Frasco ficticio',
        unidadBase: 'unidad',
      },
    ],
  });
  await admin.cliente.create({
    data: {
      id: IDS.cliente,
      empresaId: IDS.empresaR,
      tipoDocumento: 'ruc',
      numeroDocumento: '20999993021',
      nombre: 'Cliente Ficticio Descuentos S.A.C.',
    },
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  const empresaId = { in: [IDS.empresaR, IDS.empresaS] };
  await admin.pedidoLinea.deleteMany({ where: { empresaId } });
  await admin.pedido.deleteMany({ where: { empresaId } });
  await admin.proformaLinea.deleteMany({ where: { empresaId } });
  await admin.proforma.deleteMany({ where: { empresaId } });
  await admin.configuracionVentas.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('cálculo con descuento (ejemplos de la decisión 0016)', () => {
  it('5 % sobre 7 a 12.3456: descuenta 4.32 y el IGV va sobre el gravado ya descontado', async () => {
    const proforma = await crear(
      IDS.vito,
      datos({ descuento: '5', motivoDescuento: 'Cliente frecuente' }),
    );
    expect(proforma.lineas[0]).toMatchObject({
      descuento: '5',
      descuentoMonto: '4.32',
      motivoDescuento: 'Cliente frecuente',
      importe: '82.10',
    });
    expect(proforma.lineas[1]).toMatchObject({
      descuento: '0',
      descuentoMonto: '0.00',
      motivoDescuento: null,
      descuentoPor: null,
      importe: '1120.00',
    });
    // 82.10 + 1120.00 = 1202.10; IGV 18 % = 216.378 → 216.38; total 1418.48.
    expect(proforma).toMatchObject({
      descuentos: '4.32',
      gravado: '1202.10',
      igv: '216.38',
      total: '1418.48',
    });
    expect(proforma.descuento).toMatchObject({
      maximo: '5',
      tope: '5',
      estado: 'dentro_del_tope',
      aprobacion: null,
    });
  });

  it('la mitad sube: 1 a 10.00 con 12.25 % descuenta 1.23 (1.225)', async () => {
    const proforma = await crear(
      IDS.vito,
      datos(
        { cantidad: '1', precio: '10', descuento: '12.25', motivoDescuento: 'Liquidación' },
        { cantidad: '1', precio: '0.25' },
      ),
    );
    expect(proforma.lineas[0]).toMatchObject({ descuentoMonto: '1.23', importe: '8.77' });
    // Gravado 8.77 + 0.25 = 9.02; IGV 1.6236 → 1.62; total 10.64.
    expect(proforma).toMatchObject({ gravado: '9.02', igv: '1.62', total: '10.64' });
  });

  it('100 % deja la línea en cero (muestra sin costo)', async () => {
    const proforma = await crear(
      IDS.vito,
      datos(
        {},
        { cantidad: '50', precio: '2.80', descuento: '100', motivoDescuento: 'Muestra gratis' },
      ),
    );
    expect(proforma.lineas[1]).toMatchObject({ descuentoMonto: '140.00', importe: '0.00' });
    expect(proforma).toMatchObject({ gravado: '86.42', descuentos: '140.00' });
  });

  it('sin descuento todo queda como antes', async () => {
    const proforma = await crear(IDS.vito, datos());
    expect(proforma).toMatchObject({ descuentos: '0.00', gravado: '1206.42', total: '1423.58' });
    expect(proforma.descuento.estado).toBe('sin_descuento');
  });

  it('el descuento necesita motivo y no pasa de 100 %', async () => {
    const sinMotivo = await pedir('/proformas', {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: datos({ descuento: '3' }),
    });
    expect(sinMotivo.estado).toBe(400);
    expect(mensaje(sinMotivo.cuerpo)).toContain('Escribe el motivo del descuento');

    for (const descuento of ['100.01', '-1', '5.123', 'diez']) {
      const { estado } = await pedir('/proformas', {
        usuario: IDS.vito,
        metodo: 'POST',
        cuerpo: datos({ descuento, motivoDescuento: 'Prueba' }),
      });
      expect(estado, descuento).toBe(400);
    }
  });
});

describe('quién, cuándo, cuánto y por qué', () => {
  it('cada línea con descuento guarda autor y momento; editar otra línea no los cambia', async () => {
    const antes = Date.now();
    const proforma = await crear(IDS.vito, datos(DIEZ));
    const linea = proforma.lineas[0];
    expect(linea?.descuentoPor?.id).toBe(IDS.vito);
    expect(new Date(linea?.descuentoEn ?? 0).getTime()).toBeGreaterThanOrEqual(antes - 1000);

    // El Encargado cambia solo los gramos: el descuento de los frascos sigue siendo de Vito.
    const editada = await editar(IDS.eli, proforma, datos(DIEZ, { cantidad: '500' }));
    expect(editada.lineas[0]?.descuentoPor?.id).toBe(IDS.vito);
    expect(editada.lineas[0]?.descuentoEn).toBe(linea?.descuentoEn);

    // Si el Encargado cambia el descuento, el autor pasa a ser él.
    const cambiada = await editar(
      IDS.eli,
      editada,
      datos({ descuento: '8', motivoDescuento: 'Compra por volumen' }, { cantidad: '500' }),
    );
    expect(cambiada.lineas[0]?.descuentoPor?.id).toBe(IDS.eli);
  });

  it('la auditoría guarda el descuento y su motivo, y quién lo aprobó', async () => {
    const proforma = await crear(IDS.vito, datos(DIEZ));
    await aprobada(IDS.ada, proforma);
    const { cuerpo } = await pedir('/auditoria', { usuario: IDS.ada });
    const registros = respuestaAuditoriaSchema.parse(cuerpo).elementos;
    const creacion = registros.find((r) => r.tipo === 'crear_proforma');
    expect(creacion?.detalle.join(' ')).toContain('10 % (Compra por volumen)');
    const aprobacion = registros.find((r) => r.tipo === 'aprobar_descuento_proforma');
    expect(aprobacion?.autor?.id).toBe(IDS.ada);
    expect(aprobacion?.detalle.join(' ')).toContain('P-00002: 10 % (Compra por volumen)');
  });
});

describe('tope de la empresa', () => {
  it('hasta el tope (5 %) el vendedor emite sin aprobación', async () => {
    const proforma = await crear(IDS.vito, datos({ descuento: '5', motivoDescuento: 'Cliente' }));
    const { estado, cuerpo } = await emitir(IDS.vito, proforma);
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
  });

  it('sobre el tope no se emite sin aprobación, ni por el vendedor ni por el Encargado', async () => {
    const proforma = await crear(
      IDS.vito,
      datos({ descuento: '5.01', motivoDescuento: 'Cliente nuevo' }),
    );
    expect(proforma.descuento.estado).toBe('por_aprobar');
    for (const quien of [IDS.vito, IDS.eli, IDS.ada]) {
      const { estado, cuerpo } = await emitir(quien, proforma);
      expect(estado).toBe(409);
      expect(mensaje(cuerpo)).toContain('supera el tope de 5 %');
    }
    const fila = await admin.proforma.findUniqueOrThrow({ where: { id: proforma.id } });
    expect(fila.estado).toBe('borrador');
  });

  it('el vendedor no puede aprobar; nadie aprueba su propia proforma', async () => {
    const deVito = await crear(IDS.vito, datos(DIEZ));
    const vendedor = await aprobar(IDS.vito, deVito);
    expect(vendedor.estado).toBe(403);

    const deEli = await crear(IDS.eli, datos(DIEZ));
    const propia = await aprobar(IDS.eli, deEli);
    expect(propia.estado).toBe(403);
    expect(mensaje(propia.cuerpo)).toContain('tu propia proforma');
    const emision = await emitir(IDS.eli, deEli);
    expect(emision.estado).toBe(409);

    // El Administrador sí puede aprobar la del Encargado.
    const conAprobacion = await aprobada(IDS.ada, deEli);
    expect((await emitir(IDS.eli, conAprobacion)).estado).toBe(200);
  });

  it('aprobado por el Encargado, el vendedor ya puede emitir', async () => {
    const proforma = await crear(IDS.vito, datos(DIEZ));
    const conAprobacion = await aprobada(IDS.eli, proforma);
    expect(conAprobacion.descuento.estado).toBe('aprobado');
    expect(conAprobacion.descuento.aprobacion?.por.id).toBe(IDS.eli);
    const { estado, cuerpo } = await emitir(IDS.vito, conAprobacion);
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(proformaSchema.parse(cuerpo).descuento.estado).toBe('aprobado');
  });

  it('solo se aprueba lo que hace falta, una vez y sobre la versión que se vio', async () => {
    const dentro = await crear(IDS.vito, datos({ descuento: '2', motivoDescuento: 'Redondeo' }));
    expect((await aprobar(IDS.eli, dentro)).estado).toBe(409);

    const proforma = await crear(IDS.vito, datos(DIEZ));
    const vieja = proforma.actualizadoEn;
    const editada = await editar(IDS.vito, proforma, datos(DIEZ, {}, { diasVigencia: 10 }));
    const desfasada = await aprobar(IDS.eli, editada, vieja);
    expect(desfasada.estado).toBe(409);
    expect(mensaje(desfasada.cuerpo)).toContain('cambió mientras la veías');

    const conAprobacion = await aprobada(IDS.eli, editada);
    const otraVez = await aprobar(IDS.ada, conAprobacion);
    expect(otraVez.estado).toBe(409);
    expect(mensaje(otraVez.cuerpo)).toContain('ya está aprobado');
  });

  it('cambiar un descuento ya aprobado pide aprobación otra vez', async () => {
    const proforma = await aprobada(IDS.eli, await crear(IDS.vito, datos(DIEZ)));

    // Cambiar solo la condición de pago no toca los montos: la aprobación sigue.
    const sinCambioDeMontos = await editar(
      IDS.vito,
      proforma,
      datos(DIEZ, {}, { condicionPago: 'Crédito 15 días' }),
    );
    expect(sinCambioDeMontos.descuento.estado).toBe('aprobado');

    // Subir el descuento de 10 % a 12 %: vuelve a "por aprobar" y no se emite.
    const subido = await editar(
      IDS.vito,
      sinCambioDeMontos,
      datos({ descuento: '12', motivoDescuento: 'Compra por volumen' }),
    );
    expect(subido.descuento).toMatchObject({ estado: 'por_aprobar', aprobacion: null });
    expect((await emitir(IDS.vito, subido)).estado).toBe(409);

    // Cambiar cantidad o precio de una línea con descuento también.
    const reaprobada = await aprobada(IDS.eli, subido);
    const otraCantidad = await editar(
      IDS.vito,
      reaprobada,
      datos({ ...DIEZ, descuento: '12', cantidad: '8' }),
    );
    expect(otraCantidad.descuento.estado).toBe('por_aprobar');
  });

  it('editar una emitida con descuento aprobado la devuelve a borrador y pide aprobación', async () => {
    const aprobadaAntes = await aprobada(IDS.eli, await crear(IDS.vito, datos(DIEZ)));
    const emision = await emitir(IDS.vito, aprobadaAntes);
    const emitida = proformaSchema.parse(emision.cuerpo);
    const editada = await editar(
      IDS.vito,
      emitida,
      datos({ descuento: '15', motivoDescuento: 'Compra por volumen' }),
    );
    expect(editada.estado).toBe('borrador');
    expect(editada.descuento.estado).toBe('por_aprobar');
    expect((await emitir(IDS.vito, editada)).estado).toBe(409);
  });

  it('duplicar copia el descuento, pero la copia necesita su propia aprobación', async () => {
    const original = await aprobada(IDS.eli, await crear(IDS.vito, datos(DIEZ)));
    const { estado, cuerpo } = await pedir(`/proformas/${original.id}/duplicar`, {
      usuario: IDS.vito,
      metodo: 'POST',
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(201);
    const copia = proformaSchema.parse(cuerpo);
    expect(copia.lineas[0]).toMatchObject(DIEZ);
    expect(copia.descuento).toMatchObject({ estado: 'por_aprobar', aprobacion: null });
  });

  it('la base tampoco deja emitir sin aprobación ni aprobar la propia', async () => {
    const proforma = await crear(IDS.vito, datos(DIEZ));
    await expect(
      admin.proforma.update({
        where: { id: proforma.id },
        data: { estado: 'emitida', emitidaPorId: IDS.vito, emitidaEn: new Date() },
      }),
    ).rejects.toThrow(/descuento sobre el tope/);
    await expect(
      admin.proforma.update({
        where: { id: proforma.id },
        data: { descuentoAprobadoPorId: IDS.vito, descuentoAprobadoEn: new Date() },
      }),
    ).rejects.toThrow();
    // Un descuento sin motivo tampoco entra.
    await expect(
      admin.proformaLinea.updateMany({
        where: { proformaId: proforma.id, orden: 0 },
        data: { motivoDescuento: null },
      }),
    ).rejects.toThrow();
  });

  it('el tope se configura por empresa y queda en la auditoría', async () => {
    const vendedor = await pedir('/empresa/ventas', {
      usuario: IDS.vito,
      metodo: 'PUT',
      cuerpo: { topeDescuento: '50', diasAvisoSolicitud: 3, diasAvisoProforma: 3 },
    });
    expect(vendedor.estado).toBe(403);

    const inicial = await pedir('/empresa/ventas', { usuario: IDS.vito });
    expect(opcionesVentasSchema.parse(inicial.cuerpo)).toEqual({
      topeDescuento: '5',
      diasAvisoSolicitud: 3,
      diasAvisoProforma: 3,
    });

    const cambio = await pedir('/empresa/ventas', {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { topeDescuento: '10', diasAvisoSolicitud: 3, diasAvisoProforma: 4 },
    });
    expect(cambio.estado, JSON.stringify(cambio.cuerpo)).toBe(200);
    expect(opcionesVentasSchema.parse(cambio.cuerpo).topeDescuento).toBe('10');

    const proforma = await crear(IDS.vito, datos(DIEZ));
    expect(proforma.descuento).toMatchObject({ tope: '10', estado: 'dentro_del_tope' });
    expect((await emitir(IDS.vito, proforma)).estado).toBe(200);

    const { cuerpo } = await pedir('/auditoria?tipo=configurar_ventas', { usuario: IDS.ada });
    const [registro] = respuestaAuditoriaSchema.parse(cuerpo).elementos;
    expect(registro?.detalle.join(' ')).toContain('10 %');

    const invalido = await pedir('/empresa/ventas', {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { topeDescuento: '101', diasAvisoSolicitud: 0, diasAvisoProforma: 3 },
    });
    expect(invalido.estado).toBe(400);
  });
});

describe('pedido y aislamiento', () => {
  it('el pedido copia el descuento y los mismos totales e IGV', async () => {
    const proforma = await crear(
      IDS.vito,
      datos({ descuento: '5', motivoDescuento: 'Cliente frecuente' }),
    );
    const emitida = proformaSchema.parse((await emitir(IDS.vito, proforma)).cuerpo);
    const { estado, cuerpo } = await pedir('/pedidos', {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: { proformaId: emitida.id, almacenId: IDS.principal, idSolicitud: randomUUID() },
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(201);
    const pedido = pedidoSchema.parse(cuerpo);
    expect(pedido.lineas[0]).toMatchObject({
      descuento: '5',
      descuentoMonto: '4.32',
      importe: '82.10',
    });
    expect(pedido).toMatchObject({ gravado: '1202.10', igv: '216.38', total: '1418.48' });
  });

  it('otra empresa no ve ni aprueba los descuentos de esta', async () => {
    const proforma = await crear(IDS.vito, datos(DIEZ));
    const ajena = await aprobar(IDS.zoe, proforma);
    expect(ajena.estado).toBe(404);
    const fila = await admin.proforma.findUniqueOrThrow({ where: { id: proforma.id } });
    expect(fila.descuentoAprobadoPorId).toBeNull();
  });
});
