// Ventas rápidas y seguimiento (etapa 3a): solicitudes de clientes con próxima acción, bandeja
// por vendedor, duplicar una proforma con el último precio del cliente y stock disponible.
// Decisión 0015.
import {
  diaEnLima,
  proformaSchema,
  respuestaDisponibleSchema,
  respuestaSolicitudesSchema,
  solicitudSchema,
  sumarDias,
  type Solicitud,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';

const id = (fin: string) => `00000000-0000-4000-8000-000000000${fin}`;
const IDS = {
  empresaP: id('901'),
  empresaQ: id('902'),
  ada: id('911'),
  eli: id('912'),
  vito: id('913'),
  vale: id('914'),
  alma: id('915'),
  zoe: id('916'),
  principal: id('921'),
  kilos: id('931'),
  frascos: id('932'),
  cliente: id('941'),
  otroCliente: id('942'),
  clienteQ: id('943'),
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;
const pedir: AppPrueba['pedir'] = (...args) => prueba.pedir(...args);
const hoy = () => diaEnLima(new Date());

const mensaje = (cuerpo: unknown) => {
  const texto = (cuerpo as { message?: string | string[] }).message;
  return Array.isArray(texto) ? texto.join(' | ') : texto;
};

const registrar = (quien: string, cuerpo: Record<string, unknown>) =>
  pedir('/solicitudes', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: { idSolicitud: randomUUID(), ...cuerpo },
  });

async function registrada(quien: string, cuerpo: Record<string, unknown> = {}): Promise<Solicitud> {
  const { estado, cuerpo: respuesta } = await registrar(quien, {
    clienteId: IDS.cliente,
    mensaje: 'Necesito 20 kg de base, ¿precio?',
    ...cuerpo,
  });
  expect(estado, JSON.stringify(respuesta)).toBe(201);
  return solicitudSchema.parse(respuesta);
}

const accion = (quien: string, solicitudId: string, nombre: string, cuerpo: unknown = {}) =>
  pedir(`/solicitudes/${solicitudId}/${nombre}`, { usuario: quien, metodo: 'POST', cuerpo });

async function bandeja(quien: string, consulta = '') {
  const { estado, cuerpo } = await pedir(`/solicitudes${consulta}`, { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return respuestaSolicitudesSchema.parse(cuerpo);
}

async function proforma(
  quien: string,
  precio: string,
  { emitir = true, clienteId = IDS.cliente }: { emitir?: boolean; clienteId?: string } = {},
) {
  const creada = await pedir('/proformas', {
    usuario: quien,
    metodo: 'POST',
    cuerpo: {
      clienteId,
      moneda: 'PEN',
      diasVigencia: 7,
      condicionPago: 'Contado',
      lineas: [
        { productoId: IDS.kilos, cantidad: '20', precio },
        { productoId: IDS.frascos, cantidad: '50', precio: '1.8' },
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

/** Cambia la fecha directamente en la base: la API no deja programar fechas pasadas. */
async function moverFecha(solicitudId: string, dias: number) {
  await admin.solicitud.update({
    where: { id: solicitudId },
    data: { proximaFecha: new Date(`${sumarDias(hoy(), dias)}T00:00:00Z`) },
  });
}

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesP = await crearEmpresaConRoles(admin, {
    id: IDS.empresaP,
    ruc: '20999994011',
    razonSocial: 'Empresa Prueba Solicitudes P S.A.C.',
  });
  const rolesQ = await crearEmpresaConRoles(admin, {
    id: IDS.empresaQ,
    ruc: '20999994012',
    razonSocial: 'Empresa Prueba Solicitudes Q S.A.C.',
  });
  const personas = [
    [IDS.ada, 'ada', IDS.empresaP, rolesP.administrador],
    [IDS.eli, 'eli', IDS.empresaP, rolesP.encargado],
    [IDS.vito, 'vito', IDS.empresaP, rolesP.vendedor],
    [IDS.vale, 'vale', IDS.empresaP, rolesP.vendedor],
    [IDS.alma, 'alma', IDS.empresaP, rolesP.almacen],
    [IDS.zoe, 'zoe', IDS.empresaQ, rolesQ.administrador],
  ] as const;
  await admin.usuario.createMany({
    data: personas.map(([usuarioId, nombre]) => ({
      id: usuarioId,
      correo: `${nombre}.solicitudes@ejemplo.test`,
      nombre: `${nombre[0]?.toUpperCase() ?? ''}${nombre.slice(1)} Prueba`,
    })),
  });
  await admin.membresia.createMany({
    data: personas.map(([usuarioId, , empresaId, rolId]) => ({ empresaId, usuarioId, rolId })),
  });
  await admin.almacen.create({
    data: { id: IDS.principal, empresaId: IDS.empresaP, nombre: 'Almacén principal' },
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.kilos,
        empresaId: IDS.empresaP,
        codigo: 'P-00001',
        nombre: 'Base ficticia',
        unidadBase: 'kg',
      },
      {
        id: IDS.frascos,
        empresaId: IDS.empresaP,
        codigo: 'P-00002',
        nombre: 'Frasco ficticio',
        unidadBase: 'unidad',
      },
    ],
  });
  await admin.cliente.createMany({
    data: [
      {
        id: IDS.cliente,
        empresaId: IDS.empresaP,
        tipoDocumento: 'ruc',
        numeroDocumento: '20999994021',
        nombre: 'Cliente Ficticio Solicitudes S.A.C.',
      },
      {
        id: IDS.otroCliente,
        empresaId: IDS.empresaP,
        tipoDocumento: 'dni',
        numeroDocumento: '99999402',
        nombre: 'Otro Cliente Ficticio',
      },
      {
        id: IDS.clienteQ,
        empresaId: IDS.empresaQ,
        tipoDocumento: 'dni',
        numeroDocumento: '99999403',
        nombre: 'Cliente de Q',
      },
    ],
  });
  await admin.clienteContacto.create({
    data: {
      empresaId: IDS.empresaP,
      clienteId: IDS.cliente,
      orden: 0,
      nombre: 'Compras',
      telefono: '999 000 111',
    },
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  const empresaId = { in: [IDS.empresaP, IDS.empresaQ] };
  await admin.solicitud.deleteMany({ where: { empresaId } });
  await admin.proformaLinea.deleteMany({ where: { empresaId } });
  await admin.proforma.deleteMany({ where: { empresaId } });
  await admin.movimiento.deleteMany({ where: { empresaId } });
  await admin.existencia.deleteMany({ where: { empresaId } });
  await admin.costoProducto.deleteMany({ where: { empresaId } });
  await admin.ajusteLinea.deleteMany({ where: { empresaId } });
  await admin.ajuste.deleteMany({ where: { empresaId } });
  await admin.lote.deleteMany({ where: { empresaId } });
  await admin.numeracion.deleteMany({ where: { empresaId } });
  await admin.auditoria.deleteMany({ where: { empresaId } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('registrar una solicitud', () => {
  it('basta con el cliente y el mensaje: queda por cotizar, con "Cotizar" para hoy', async () => {
    const solicitud = await registrada(IDS.vito);
    expect(solicitud).toMatchObject({
      estado: 'por_cotizar',
      cliente: { id: IDS.cliente, telefono: '999 000 111' },
      vendedor: { id: IDS.vito },
      creadaPor: { id: IDS.vito },
      mensaje: 'Necesito 20 kg de base, ¿precio?',
      proximaAccion: 'Cotizar',
      proximaFecha: hoy(),
      urgencia: 'hoy',
      proforma: null,
      cierre: null,
    });
    const auditoria = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidad: 'solicitud', entidadId: solicitud.id },
    });
    expect(auditoria.map((a) => a.accion)).toEqual(['crear_solicitud']);
  });

  it('sin cliente o sin mensaje no se registra', async () => {
    const sinCliente = await registrar(IDS.vito, { mensaje: 'Hola' });
    expect(sinCliente.estado).toBe(400);
    expect(mensaje(sinCliente.cuerpo)).toContain('Elige un cliente');
    const sinMensaje = await registrar(IDS.vito, { clienteId: IDS.cliente, mensaje: '  ' });
    expect(sinMensaje.estado).toBe(400);
    expect(mensaje(sinMensaje.cuerpo)).toContain('Escribe lo que pidió el cliente');
    expect(await admin.solicitud.count({ where: { empresaId: IDS.empresaP } })).toBe(0);
  });

  it('acepta otra próxima acción y fecha, pero no una fecha pasada', async () => {
    const manana = sumarDias(hoy(), 1);
    const solicitud = await registrada(IDS.vito, {
      proximaAccion: 'Llamar al jefe de compras',
      proximaFecha: manana,
    });
    expect(solicitud).toMatchObject({
      proximaAccion: 'Llamar al jefe de compras',
      proximaFecha: manana,
      urgencia: 'proxima',
    });
    const pasada = await registrar(IDS.vito, {
      clienteId: IDS.cliente,
      mensaje: 'Hola',
      proximaFecha: sumarDias(hoy(), -1),
    });
    expect(pasada.estado).toBe(400);
    expect(mensaje(pasada.cuerpo)).toContain('fecha pasada');
  });

  it('enviar dos veces la misma solicitud no la duplica', async () => {
    const idSolicitud = randomUUID();
    const cuerpo = { clienteId: IDS.cliente, mensaje: 'Precio de frascos', idSolicitud };
    const [a, b] = await Promise.all([registrar(IDS.vito, cuerpo), registrar(IDS.vito, cuerpo)]);
    expect([a.estado, b.estado]).toEqual([201, 201]);
    expect(solicitudSchema.parse(a.cuerpo).id).toBe(solicitudSchema.parse(b.cuerpo).id);
    expect(await admin.solicitud.count({ where: { empresaId: IDS.empresaP } })).toBe(1);
  });

  it('un cliente desactivado o de otra empresa no se acepta', async () => {
    const deOtra = await registrar(IDS.vito, { clienteId: IDS.clienteQ, mensaje: 'Hola' });
    expect(deOtra.estado).toBe(400);
    await admin.cliente.update({ where: { id: IDS.otroCliente }, data: { activo: false } });
    try {
      const desactivado = await registrar(IDS.vito, {
        clienteId: IDS.otroCliente,
        mensaje: 'Hola',
      });
      expect(desactivado.estado).toBe(400);
      expect(mensaje(desactivado.cuerpo)).toContain('desactivado');
    } finally {
      await admin.cliente.update({ where: { id: IDS.otroCliente }, data: { activo: true } });
    }
  });
});

describe('ninguna solicitud abierta queda sin próxima fecha', () => {
  it('reprogramar pide acción y fecha de hoy en adelante', async () => {
    const solicitud = await registrada(IDS.vito);
    const sinFecha = await accion(IDS.vito, solicitud.id, 'seguimiento', {
      proximaAccion: 'Llamar',
    });
    expect(sinFecha.estado).toBe(400);
    const pasada = await accion(IDS.vito, solicitud.id, 'seguimiento', {
      proximaAccion: 'Llamar',
      proximaFecha: sumarDias(hoy(), -2),
    });
    expect(pasada.estado).toBe(400);
    const bien = await accion(IDS.vito, solicitud.id, 'seguimiento', {
      proximaAccion: 'Llamar el lunes',
      proximaFecha: sumarDias(hoy(), 3),
    });
    expect(bien.estado, JSON.stringify(bien.cuerpo)).toBe(200);
    expect(solicitudSchema.parse(bien.cuerpo)).toMatchObject({
      proximaAccion: 'Llamar el lunes',
      proximaFecha: sumarDias(hoy(), 3),
    });
  });

  it('al vincular la proforma enviada propone preguntar en 2 días', async () => {
    const solicitud = await registrada(IDS.vito);
    const borrador = await proforma(IDS.vito, '22', { emitir: false });
    const sinEmitir = await accion(IDS.vito, solicitud.id, 'proforma', {
      proformaId: borrador.id,
    });
    expect(sinEmitir.estado).toBe(409);
    expect(mensaje(sinEmitir.cuerpo)).toContain('Emite la proforma');
    const deOtroCliente = await proforma(IDS.vito, '22', { clienteId: IDS.otroCliente });
    const otro = await accion(IDS.vito, solicitud.id, 'proforma', {
      proformaId: deOtroCliente.id,
    });
    expect(otro.estado).toBe(400);
    expect(mensaje(otro.cuerpo)).toContain('es de otro cliente');

    const emitida = await proforma(IDS.vito, '22');
    const enviada = await accion(IDS.vito, solicitud.id, 'proforma', { proformaId: emitida.id });
    expect(enviada.estado, JSON.stringify(enviada.cuerpo)).toBe(200);
    expect(solicitudSchema.parse(enviada.cuerpo)).toMatchObject({
      estado: 'enviada',
      proforma: { id: emitida.id, numero: emitida.numero, total: emitida.total },
      proximaAccion: 'Preguntar si acepta la proforma',
      proximaFecha: sumarDias(hoy(), 2),
    });
  });

  it('ganada o perdida se cierra sin próxima acción; perdida siempre con motivo', async () => {
    const ganada = await registrada(IDS.vito);
    const g = await accion(IDS.vito, ganada.id, 'ganar', { nota: 'Pagó por adelantado' });
    expect(g.estado, JSON.stringify(g.cuerpo)).toBe(200);
    expect(solicitudSchema.parse(g.cuerpo)).toMatchObject({
      estado: 'ganada',
      proximaAccion: null,
      proximaFecha: null,
      urgencia: null,
      cierre: { por: { id: IDS.vito }, motivo: 'Pagó por adelantado' },
    });

    const perdida = await registrada(IDS.vito);
    const sinMotivo = await accion(IDS.vito, perdida.id, 'perder', {});
    expect(sinMotivo.estado).toBe(400);
    expect(mensaje(sinMotivo.cuerpo)).toContain('por qué se perdió');
    const p = await accion(IDS.vito, perdida.id, 'perder', { motivo: 'Precio alto' });
    expect(p.estado).toBe(200);
    expect(solicitudSchema.parse(p.cuerpo)).toMatchObject({
      estado: 'perdida',
      cierre: { motivo: 'Precio alto' },
    });
    // Cerrada no se reprograma ni se vuelve a cerrar.
    const otra = await accion(IDS.vito, perdida.id, 'ganar', {});
    expect(otra.estado).toBe(409);
    const reprogramar = await accion(IDS.vito, perdida.id, 'seguimiento', {
      proximaAccion: 'Llamar',
      proximaFecha: hoy(),
    });
    expect(reprogramar.estado).toBe(409);

    const auditoria = await admin.auditoria.findMany({
      where: { empresaId: IDS.empresaP, entidadId: perdida.id },
      orderBy: { fecha: 'asc' },
    });
    expect(auditoria.map((a) => a.accion)).toEqual(['crear_solicitud', 'cerrar_solicitud']);
    expect(auditoria[1]?.valorNuevo).toMatchObject({ estado: 'Perdida', motivo: 'Precio alto' });
  });

  it('la base tampoco acepta una abierta sin fecha', async () => {
    const solicitud = await registrada(IDS.vito);
    await expect(
      admin.solicitud.update({
        where: { id: solicitud.id },
        data: { proximaFecha: null, proximaAccion: null },
      }),
    ).rejects.toThrow(/solicitudes_proxima/);
    await expect(
      admin.solicitud.update({ where: { id: solicitud.id }, data: { proximaFecha: null } }),
    ).rejects.toThrow(/solicitudes_proxima/);
    const sinFecha = await admin.solicitud.count({
      where: { estado: { in: ['por_cotizar', 'enviada'] }, proximaFecha: null },
    });
    expect(sinFecha).toBe(0);
  });
});

describe('bandeja', () => {
  it('las atrasadas aparecen primero, de la más vieja a la más nueva', async () => {
    const enTres = await registrada(IDS.vito, { mensaje: 'En tres días' });
    const hoyMismo = await registrada(IDS.vito, { mensaje: 'Hoy' });
    const haceCinco = await registrada(IDS.vito, { mensaje: 'Hace cinco días' });
    const ayer = await registrada(IDS.vito, { mensaje: 'Ayer' });
    await moverFecha(enTres.id, 3);
    await moverFecha(haceCinco.id, -5);
    await moverFecha(ayer.id, -1);

    const porCotizar = await bandeja(IDS.vito, '?vista=por_cotizar');
    expect(porCotizar.elementos.map((s) => [s.mensaje, s.urgencia])).toEqual([
      ['Hace cinco días', 'atrasada'],
      ['Ayer', 'atrasada'],
      ['Hoy', 'hoy'],
      ['En tres días', 'proxima'],
    ]);

    // "Por seguir hoy" (la vista inicial): atrasadas y de hoy, sin las de días siguientes.
    const porSeguir = await bandeja(IDS.vito);
    expect(porSeguir.elementos.map((s) => s.mensaje)).toEqual(['Hace cinco días', 'Ayer', 'Hoy']);
    expect(porSeguir.hoy).toBe(hoy());
    expect(porSeguir.conteos).toEqual({
      por_seguir: 3,
      por_cotizar: 4,
      enviadas: 0,
      ganadas: 0,
      perdidas: 0,
    });
    expect(hoyMismo.urgencia).toBe('hoy');
  });

  it('las ganadas y perdidas salen en su pestaña, la última primero', async () => {
    const a = await registrada(IDS.vito, { mensaje: 'Primera' });
    const b = await registrada(IDS.vito, { mensaje: 'Segunda' });
    expect((await accion(IDS.vito, a.id, 'perder', { motivo: 'Sin stock' })).estado).toBe(200);
    expect((await accion(IDS.vito, b.id, 'perder', { motivo: 'Compró a otro' })).estado).toBe(200);
    const perdidas = await bandeja(IDS.vito, '?vista=perdidas');
    expect(perdidas.elementos.map((s) => s.cierre?.motivo)).toEqual(['Compró a otro', 'Sin stock']);
    expect((await bandeja(IDS.vito, '?vista=por_cotizar')).total).toBe(0);
  });

  it('busca por cliente o por el texto del mensaje', async () => {
    await registrada(IDS.vito, { mensaje: 'Glicerina para jabones' });
    await registrada(IDS.vito, { clienteId: IDS.otroCliente, mensaje: 'Precio de frascos' });
    const porMensaje = await bandeja(IDS.vito, '?vista=por_cotizar&busqueda=glicerina');
    expect(porMensaje.elementos.map((s) => s.mensaje)).toEqual(['Glicerina para jabones']);
    const porCliente = await bandeja(IDS.vito, '?vista=por_cotizar&busqueda=otro%20cliente');
    expect(porCliente.elementos.map((s) => s.mensaje)).toEqual(['Precio de frascos']);
  });
});

describe('cada vendedor ve solo lo que sus permisos permiten', () => {
  it('un vendedor ve y trabaja solo sus solicitudes', async () => {
    const deVito = await registrada(IDS.vito, { mensaje: 'De Vito' });
    await registrada(IDS.vale, { mensaje: 'De Vale' });

    const deVale = await bandeja(IDS.vale, '?vista=por_cotizar');
    expect(deVale.elementos.map((s) => s.mensaje)).toEqual(['De Vale']);
    expect(deVale.vendedores).toEqual([]);
    // Aunque pida el filtro de otro vendedor, sigue viendo solo las suyas.
    const conFiltro = await bandeja(IDS.vale, `?vista=por_cotizar&vendedorId=${IDS.vito}`);
    expect(conFiltro.elementos.map((s) => s.mensaje)).toEqual(['De Vale']);

    const ver = await pedir(`/solicitudes/${deVito.id}`, { usuario: IDS.vale });
    expect(ver.estado).toBe(404);
    const reprogramar = await accion(IDS.vale, deVito.id, 'seguimiento', {
      proximaAccion: 'Llamar',
      proximaFecha: hoy(),
    });
    expect(reprogramar.estado).toBe(404);
    expect((await accion(IDS.vale, deVito.id, 'perder', { motivo: 'Lo cierro yo' })).estado).toBe(
      404,
    );

    const aNombreDeOtro = await registrar(IDS.vale, {
      clienteId: IDS.cliente,
      mensaje: 'Para Vito',
      vendedorId: IDS.vito,
    });
    expect(aNombreDeOtro.estado).toBe(400);
    expect(mensaje(aNombreDeOtro.cuerpo)).toContain('a tu nombre');
  });

  it('el encargado ve las de todos, filtra por vendedor y registra a nombre de otro', async () => {
    await registrada(IDS.vito, { mensaje: 'De Vito' });
    await registrada(IDS.vale, { mensaje: 'De Vale' });
    const todas = await bandeja(IDS.eli, '?vista=por_cotizar');
    expect(todas.elementos.map((s) => s.mensaje).sort()).toEqual(['De Vale', 'De Vito']);
    expect(todas.vendedores.map((v) => v.id)).toContain(IDS.vito);
    const soloVito = await bandeja(IDS.eli, `?vista=por_cotizar&vendedorId=${IDS.vito}`);
    expect(soloVito.elementos.map((s) => s.mensaje)).toEqual(['De Vito']);

    const paraVito = await registrada(IDS.eli, { mensaje: 'Encargo', vendedorId: IDS.vito });
    expect(paraVito).toMatchObject({ vendedor: { id: IDS.vito }, creadaPor: { id: IDS.eli } });
    const vitoLaVe = await pedir(`/solicitudes/${paraVito.id}`, { usuario: IDS.vito });
    expect(vitoLaVe.estado).toBe(200);
  });

  it('sin el permiso no entra; otra empresa no ve nada', async () => {
    const solicitud = await registrada(IDS.vito);
    expect((await pedir('/solicitudes', { usuario: IDS.alma })).estado).toBe(403);
    expect((await registrar(IDS.alma, { clienteId: IDS.cliente, mensaje: 'Hola' })).estado).toBe(
      403,
    );
    expect((await pedir(`/solicitudes/${solicitud.id}`, { usuario: IDS.zoe })).estado).toBe(404);
    const deQ = await bandeja(IDS.zoe, '?vista=por_cotizar');
    expect(deQ.total).toBe(0);
    const perder = await accion(IDS.zoe, solicitud.id, 'perder', { motivo: 'Desde otra empresa' });
    expect(perder.estado).toBe(404);
  });
});

describe('duplicar una proforma', () => {
  it('copia los productos con el último precio del cliente y no cambia la original', async () => {
    const original = await proforma(IDS.vito, '22');
    // Después se le cotizó la base a 25: ese es ahora su precio de referencia.
    await proforma(IDS.eli, '25');
    const antes = await pedir(`/proformas/${original.id}`, { usuario: IDS.vito });
    const lineasAntes = await admin.proformaLinea.findMany({
      where: { proformaId: original.id },
      orderBy: { orden: 'asc' },
    });

    const { estado, cuerpo } = await pedir(`/proformas/${original.id}/duplicar`, {
      usuario: IDS.vale,
      metodo: 'POST',
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(201);
    const copia = proformaSchema.parse(cuerpo);
    expect(copia.id).not.toBe(original.id);
    expect(copia.numero).not.toBe(original.numero);
    expect(copia).toMatchObject({
      estado: 'borrador',
      cliente: { id: IDS.cliente },
      vendedor: { id: IDS.vale },
      moneda: 'PEN',
      diasVigencia: 7,
      condicionPago: 'Contado',
      emision: null,
    });
    expect(copia.lineas.map((l) => [l.codigo, l.cantidad, l.precio])).toEqual([
      ['P-00001', '20', '25'],
      ['P-00002', '50', '1.8'],
    ]);

    const despues = await pedir(`/proformas/${original.id}`, { usuario: IDS.vito });
    expect(despues.cuerpo).toEqual(antes.cuerpo);
    const lineasDespues = await admin.proformaLinea.findMany({
      where: { proformaId: original.id },
      orderBy: { orden: 'asc' },
    });
    expect(lineasDespues).toEqual(lineasAntes);
  });

  it('sin precio de referencia, se queda con el de la original', async () => {
    const original = await proforma(IDS.vito, '30', { emitir: false });
    const { estado, cuerpo } = await pedir(`/proformas/${original.id}/duplicar`, {
      usuario: IDS.vito,
      metodo: 'POST',
    });
    expect(estado).toBe(201);
    expect(proformaSchema.parse(cuerpo).lineas.map((l) => l.precio)).toEqual(['30', '1.8']);
  });

  it('sin permiso para crear proformas, o desde otra empresa, no se duplica', async () => {
    const original = await proforma(IDS.vito, '22');
    const almacen = await pedir(`/proformas/${original.id}/duplicar`, {
      usuario: IDS.alma,
      metodo: 'POST',
    });
    expect(almacen.estado).toBe(403);
    const otraEmpresa = await pedir(`/proformas/${original.id}/duplicar`, {
      usuario: IDS.zoe,
      metodo: 'POST',
    });
    expect(otraEmpresa.estado).toBe(404);
    expect(await admin.proforma.count({ where: { empresaId: IDS.empresaP } })).toBe(1);
  });
});

describe('stock a la vista', () => {
  it('muestra lo disponible por producto, sin lotes vencidos', async () => {
    const inicial = await pedir('/ajustes', {
      usuario: IDS.ada,
      metodo: 'POST',
      cuerpo: {
        tipo: 'inventario_inicial',
        almacenId: IDS.principal,
        idSolicitud: randomUUID(),
        motivo: 'Stock para la prueba',
        lineas: [
          { productoId: IDS.kilos, cantidad: '12.5', lote: 'A', costoUnitario: '20' },
          {
            productoId: IDS.kilos,
            cantidad: '4',
            lote: 'V',
            vencimiento: '2020-01-31',
            costoUnitario: '20',
          },
        ],
      },
    });
    expect(inicial.estado, JSON.stringify(inicial.cuerpo)).toBe(201);
    const { estado, cuerpo } = await pedir(
      `/inventario/disponible?productoIds=${IDS.kilos},${IDS.frascos}`,
      { usuario: IDS.vito },
    );
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(respuestaDisponibleSchema.parse(cuerpo)).toEqual({
      [IDS.kilos]: '12.5',
      [IDS.frascos]: '0',
    });
  });
});
