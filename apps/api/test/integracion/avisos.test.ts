// Avisos dentro de Lotiva (etapa 3b, decisión 0016): clientes sin atender, proformas sin
// respuesta y descuentos por aprobar. Se cuentan por días de Lima; sin repetidos; cada
// persona ve solo los suyos; desaparecen al atenderlos.
import {
  diaEnLima,
  inicioDelDiaEnLima,
  proformaSchema,
  respuestaAvisosSchema,
  solicitudSchema,
  sumarDias,
  type Aviso,
  type Proforma,
  type Solicitud,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaT: id('801'),
  empresaU: id('802'),
  ada: id('811'),
  eli: id('812'),
  vito: id('813'),
  vale: id('814'),
  zoe: id('815'),
  principal: id('821'),
  kilos: id('831'),
  cliente: id('841'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const hoy = () => diaEnLima(new Date());
const MINUTO = 60_000;

async function avisos(quien: string, consulta = ''): Promise<Aviso[]> {
  const { estado, cuerpo } = await pedir(`/avisos${consulta}`, { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaAvisosSchema.parse(cuerpo).elementos;
}

async function solicitud(quien: string): Promise<Solicitud> {
  const { estado, cuerpo } = await pedir('/solicitudes', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { idSolicitud: randomUUID(), clienteId: IDS.cliente, mensaje: 'Precio de 20 kg' },
  });
  expect(estado, JSON.stringify(cuerpo)).toBe(201);
  return solicitudSchema.parse(cuerpo);
}

async function proforma(
  quien: string,
  { emitir = true, descuento = '0' }: { emitir?: boolean; descuento?: string } = {},
): Promise<Proforma> {
  const creada = await pedir('/proformas', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: {
      clienteId: IDS.cliente,
      moneda: 'PEN',
      diasVigencia: 30,
      lineas: [
        {
          productoId: IDS.kilos,
          cantidad: '20',
          precio: '15',
          descuento,
          motivoDescuento: descuento === '0' ? null : 'Compra grande',
        },
      ],
    },
  });
  expect(creada.estado, JSON.stringify(creada.cuerpo)).toBe(201);
  const datos = proformaSchema.parse(creada.cuerpo);
  if (!emitir) return datos;
  const emitida = await pedir(`/proformas/${datos.id}/emitir`, {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { actualizadoEn: datos.actualizadoEn },
  });
  expect(emitida.estado, JSON.stringify(emitida.cuerpo)).toBe(200);
  return proformaSchema.parse(emitida.cuerpo);
}

/** Momento de Lima: `dias` antes de hoy, a la hora y minuto dados. */
const haceDias = (dias: number, hora = 10, minuto = 0) =>
  new Date(inicioDelDiaEnLima(sumarDias(hoy(), -dias)).getTime() + (hora * 60 + minuto) * MINUTO);

const registradaEn = (solicitudId: string, momento: Date) =>
  admin.solicitud.update({ where: { id: solicitudId }, data: { creadaEn: momento } });
const emitidaEn = (proformaId: string, momento: Date) =>
  admin.proforma.update({ where: { id: proformaId }, data: { emitidaEn: momento } });

const atender = (quien: string, tipo: string, entidad: string) =>
  pedir('/avisos/atendido', { usuario: quien, metodo: 'POST', cuerpo: { tipo, id: entidad } });

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesT = await crearEmpresaConRoles(admin, {
    id: IDS.empresaT,
    ruc: '20999993021',
    razonSocial: 'Empresa Prueba Avisos T S.A.C.',
  });
  const rolesU = await crearEmpresaConRoles(admin, {
    id: IDS.empresaU,
    ruc: '20999993022',
    razonSocial: 'Empresa Prueba Avisos U S.A.C.',
  });
  const personas = [
    [IDS.ada, 'ada', IDS.empresaT, rolesT.administrador],
    [IDS.eli, 'eli', IDS.empresaT, rolesT.encargado],
    [IDS.vito, 'vito', IDS.empresaT, rolesT.vendedor],
    [IDS.vale, 'vale', IDS.empresaT, rolesT.vendedor],
    [IDS.zoe, 'zoe', IDS.empresaU, rolesU.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([usuarioId, nombre]) => ({
      id: usuarioId,
      correo: `${nombre}.avisos@ejemplo.test`,
      nombre: `${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.almacen.create({
    data: { id: IDS.principal, empresaId: IDS.empresaT, nombre: 'Almacén principal' },
  });
  await admin.producto.create({
    data: {
      id: IDS.kilos,
      empresaId: IDS.empresaT,
      codigo: 'P-00001',
      nombre: 'Base ficticia',
      unidadBase: 'kg',
    },
  });
  await admin.cliente.create({
    data: {
      id: IDS.cliente,
      empresaId: IDS.empresaT,
      tipoDocumento: 'ruc',
      numeroDocumento: '20999993031',
      nombre: 'Cliente Ficticio Avisos S.A.C.',
    },
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  const empresaId = { in: [IDS.empresaT, IDS.empresaU] };
  await admin.avisoAtendido.deleteMany({ where: { empresaId } });
  await admin.solicitud.deleteMany({ where: { empresaId } });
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

describe('cliente sin atender', () => {
  it('sale a los 3 días de Lima de registrada, no antes', async () => {
    const nueva = await solicitud(IDS.vito);
    expect(await avisos(IDS.vito)).toEqual([]);

    // 00:01 de hace 2 días en Lima: todavía no.
    await registradaEn(nueva.id, haceDias(2, 0, 1));
    expect(await avisos(IDS.vito)).toEqual([]);

    // 23:59 de hace 3 días en Lima (en UTC ya es el día siguiente): sí, con 3 días.
    await registradaEn(nueva.id, haceDias(3, 23, 59));
    const [aviso, ...otros] = await avisos(IDS.vito);
    expect(otros).toEqual([]);
    expect(aviso).toMatchObject({
      tipo: 'cliente_sin_atender',
      id: nueva.id,
      cliente: 'Cliente Ficticio Avisos S.A.C.',
      detalle: 'Precio de 20 kg',
      desde: sumarDias(hoy(), -3),
      dias: 3,
    });
  });

  it('cada vendedor ve solo los suyos (tampoco el Encargado ve los de otros)', async () => {
    const deVito = await solicitud(IDS.vito);
    const deVale = await solicitud(IDS.vale);
    await registradaEn(deVito.id, haceDias(4));
    await registradaEn(deVale.id, haceDias(5));
    expect((await avisos(IDS.vito)).map((a) => a.id)).toEqual([deVito.id]);
    expect((await avisos(IDS.vale)).map((a) => a.id)).toEqual([deVale.id]);
    expect(await avisos(IDS.eli)).toEqual([]);
    expect(await avisos(IDS.zoe)).toEqual([]);
  });

  it('desaparece al enviarle la proforma y no se repite', async () => {
    const nueva = await solicitud(IDS.vito);
    await registradaEn(nueva.id, haceDias(3));
    expect(await avisos(IDS.vito)).toHaveLength(1);
    const enviada = await proforma(IDS.vito);
    const { estado, cuerpo } = await pedir(`/solicitudes/${nueva.id}/proforma`, {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: { proformaId: enviada.id },
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(await avisos(IDS.vito)).toEqual([]);
  });

  it('marcarlo atendido lo quita para siempre; otro vendedor no puede', async () => {
    const nueva = await solicitud(IDS.vito);
    await registradaEn(nueva.id, haceDias(6));
    expect((await atender(IDS.vale, 'cliente_sin_atender', nueva.id)).estado).toBe(404);
    expect((await atender(IDS.zoe, 'cliente_sin_atender', nueva.id)).estado).toBe(404);
    expect(await avisos(IDS.vito)).toHaveLength(1);

    expect((await atender(IDS.vito, 'cliente_sin_atender', nueva.id)).estado).toBe(204);
    // Repetirlo no falla ni duplica.
    expect((await atender(IDS.vito, 'cliente_sin_atender', nueva.id)).estado).toBe(204);
    expect(await admin.avisoAtendido.count({ where: { entidadId: nueva.id } })).toBe(1);
    expect(await avisos(IDS.vito)).toEqual([]);
  });

  it('los días se configuran por empresa', async () => {
    const nueva = await solicitud(IDS.vito);
    await registradaEn(nueva.id, haceDias(3));
    const cambio = await pedir('/empresa/ventas', {
      usuario: IDS.ada,
      metodo: 'PUT',
      cuerpo: { topeDescuento: '5', diasAvisoSolicitud: 4, diasAvisoProforma: 3 },
    });
    expect(cambio.estado, JSON.stringify(cambio.cuerpo)).toBe(200);
    expect(await avisos(IDS.vito)).toEqual([]);
    await registradaEn(nueva.id, haceDias(4));
    expect(await avisos(IDS.vito)).toHaveLength(1);
  });
});

describe('proforma sin respuesta', () => {
  it('sale a los 3 días de emitida, no antes', async () => {
    const emitida = await proforma(IDS.vito);
    await emitidaEn(emitida.id, haceDias(2, 23, 59));
    expect(await avisos(IDS.vito)).toEqual([]);
    await emitidaEn(emitida.id, haceDias(3, 0, 1));
    expect(await avisos(IDS.vito)).toEqual([
      expect.objectContaining({
        tipo: 'proforma_sin_respuesta',
        id: emitida.id,
        detalle: emitida.numero,
        dias: 3,
      }),
    ]);
    // Un borrador nunca sale como sin respuesta.
    await proforma(IDS.vito, { emitir: false });
    expect(await avisos(IDS.vito)).toHaveLength(1);
    // Otro vendedor no la ve.
    expect(await avisos(IDS.vale)).toEqual([]);
  });

  it('desaparece con el pedido, al anularla o al cerrar su solicitud', async () => {
    const conPedido = await proforma(IDS.vito);
    const anulada = await proforma(IDS.vito);
    const perdida = await proforma(IDS.vito);
    for (const p of [conPedido, anulada, perdida]) await emitidaEn(p.id, haceDias(5));
    expect(await avisos(IDS.vito)).toHaveLength(3);

    const pedido = await pedir('/pedidos', {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: { proformaId: conPedido.id, almacenId: IDS.principal, idSolicitud: randomUUID() },
    });
    expect(pedido.estado, JSON.stringify(pedido.cuerpo)).toBe(201);

    const anulacion = await pedir(`/proformas/${anulada.id}/anular`, {
      usuario: IDS.eli,
      metodo: 'POST',
      cuerpo: { motivo: 'El cliente compró en otro lado' },
    });
    expect(anulacion.estado).toBe(200);

    const nueva = await solicitud(IDS.vito);
    await pedir(`/solicitudes/${nueva.id}/proforma`, {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: { proformaId: perdida.id },
    });
    const cierre = await pedir(`/solicitudes/${nueva.id}/perder`, {
      usuario: IDS.vito,
      metodo: 'POST',
      cuerpo: { motivo: 'Precio alto' },
    });
    expect(cierre.estado, JSON.stringify(cierre.cuerpo)).toBe(200);

    expect(await avisos(IDS.vito)).toEqual([]);
  });

  it('marcarla atendida la quita sin cambiar la proforma', async () => {
    const emitida = await proforma(IDS.vito);
    await emitidaEn(emitida.id, haceDias(3));
    expect((await atender(IDS.vito, 'proforma_sin_respuesta', emitida.id)).estado).toBe(204);
    expect(await avisos(IDS.vito)).toEqual([]);
    const fila = await admin.proforma.findUniqueOrThrow({ where: { id: emitida.id } });
    expect(fila.estado).toBe('emitida');
  });

  it('el aviso de descuento no se puede marcar atendido a mano', async () => {
    const conDescuento = await proforma(IDS.vito, { emitir: false, descuento: '10' });
    const { estado } = await atender(IDS.eli, 'descuento_por_aprobar', conDescuento.id);
    expect(estado).toBe(400);
  });
});

describe('descuento por aprobar', () => {
  it('le sale a quien puede aprobar (no al vendedor) y se va al aprobarlo', async () => {
    const borrador = await proforma(IDS.vito, { emitir: false, descuento: '10' });
    await proforma(IDS.vito, { emitir: false, descuento: '5' });
    expect(await avisos(IDS.vito)).toEqual([]);
    expect(await avisos(IDS.vale)).toEqual([]);
    for (const quien of [IDS.eli, IDS.ada]) {
      expect(await avisos(quien)).toEqual([
        expect.objectContaining({
          tipo: 'descuento_por_aprobar',
          id: borrador.id,
          vendedor: 'Vito Prueba',
          dias: 0,
        }),
      ]);
    }
    expect(await avisos(IDS.zoe)).toEqual([]);

    const aprobacion = await pedir(`/proformas/${borrador.id}/aprobar-descuento`, {
      usuario: IDS.eli,
      metodo: 'POST',
      cuerpo: { actualizadoEn: borrador.actualizadoEn },
    });
    expect(aprobacion.estado).toBe(200);
    expect(await avisos(IDS.eli)).toEqual([]);
    expect(await avisos(IDS.ada)).toEqual([]);
  });
});

describe('orden y paginación', () => {
  it('los más antiguos primero, 20 por página', async () => {
    const lista: Solicitud[] = [];
    for (let i = 0; i < 22; i++) lista.push(await solicitud(IDS.vito));
    for (const [i, s] of lista.entries()) await registradaEn(s.id, haceDias(3 + i));
    const { cuerpo } = await pedir('/avisos', { usuario: IDS.vito });
    const primera = respuestaAvisosSchema.parse(cuerpo);
    expect(primera.total).toBe(22);
    expect(primera.elementos).toHaveLength(20);
    expect(primera.elementos[0]?.dias).toBe(24);
    const segunda = await avisos(IDS.vito, '?pagina=2');
    expect(segunda.map((a) => a.dias)).toEqual([4, 3]);
  });
});
