// Precio de lista por producto (paso 3, tarea 3c), con PostgreSQL real.
import { productoSchema, respuestaAuditoriaSchema, respuestaProductosSchema } from '@lotiva/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { crearEmpresaConRoles, iniciarAppPrueba, type AppPrueba } from './app-prueba.js';
import { clienteAdmin } from './datos.js';
import { urlApiPruebas } from './entorno.js';

// Empresa S: Sara (Administradora), Elsa (Encargada) y Tito (Vendedor).
// Empresa T: Tania (Administradora).
const IDS = {
  empresaS: '00000000-0000-4000-8000-0000000008e1',
  empresaT: '00000000-0000-4000-8000-0000000008e2',
  sara: '00000000-0000-4000-8000-0000000008a1',
  elsa: '00000000-0000-4000-8000-0000000008b1',
  tito: '00000000-0000-4000-8000-0000000008c1',
  tania: '00000000-0000-4000-8000-0000000008d1',
  productoS: '00000000-0000-4000-8000-0000000008f1',
  productoT: '00000000-0000-4000-8000-0000000008f2',
} as const;

let admin: PrismaClient;
let prueba: AppPrueba;

const ruta = (id: string) => `/productos/${id}/precio-lista`;

const cambiarPrecio = (quien: string, id: string, cuerpo: unknown) =>
  prueba.pedir(ruta(id), { usuario: quien, metodo: 'PUT', cuerpo });

const ver = async (quien: string, id: string = IDS.productoS) => {
  const { estado, cuerpo } = await prueba.pedir(`/productos/${id}`, { usuario: quien });
  expect(estado, JSON.stringify(cuerpo)).toBe(200);
  return productoSchema.parse(cuerpo);
};

const registrosDePrecio = () =>
  admin.auditoria.findMany({
    where: { empresaId: IDS.empresaS, accion: 'cambiar_precio_lista' },
    orderBy: { fecha: 'asc' },
    select: { valorAnterior: true, valorNuevo: true, usuarioId: true },
  });

beforeAll(async () => {
  admin = clienteAdmin();
  const rolesS = await crearEmpresaConRoles(admin, {
    id: IDS.empresaS,
    ruc: '20999999991',
    razonSocial: 'Empresa Prueba S S.A.C.',
  });
  const rolesT = await crearEmpresaConRoles(admin, {
    id: IDS.empresaT,
    ruc: '20999999992',
    razonSocial: 'Empresa Prueba T S.A.C.',
  });
  await admin.usuario.createMany({
    data: [
      { id: IDS.sara, correo: 'sara.precios@ejemplo.test', nombre: 'Sara Prueba' },
      { id: IDS.elsa, correo: 'elsa.precios@ejemplo.test', nombre: 'Elsa Prueba' },
      { id: IDS.tito, correo: 'tito.precios@ejemplo.test', nombre: 'Tito Prueba' },
      { id: IDS.tania, correo: 'tania.precios@ejemplo.test', nombre: 'Tania Prueba' },
    ],
  });
  await admin.membresia.createMany({
    data: [
      { empresaId: IDS.empresaS, usuarioId: IDS.sara, rolId: rolesS.administrador },
      { empresaId: IDS.empresaS, usuarioId: IDS.elsa, rolId: rolesS.encargado },
      { empresaId: IDS.empresaS, usuarioId: IDS.tito, rolId: rolesS.vendedor },
      { empresaId: IDS.empresaT, usuarioId: IDS.tania, rolId: rolesT.administrador },
    ],
  });
  await admin.producto.createMany({
    data: [
      {
        id: IDS.productoS,
        empresaId: IDS.empresaS,
        codigo: 'P-00001',
        nombre: 'Ácido ficticio',
        unidadBase: 'kg',
      },
      {
        id: IDS.productoT,
        empresaId: IDS.empresaT,
        codigo: 'P-00001',
        nombre: 'Glicerina ficticia',
        unidadBase: 'L',
        precioLista: '8',
        monedaPrecioLista: 'PEN',
      },
    ],
  });
  prueba = await iniciarAppPrueba();
});

beforeEach(async () => {
  // Cada prueba empieza con el producto de S en kg, sin precio y sin registros.
  await admin.producto.update({
    where: { id: IDS.productoS },
    data: { unidadBase: 'kg', precioLista: null, monedaPrecioLista: null },
  });
  await admin.auditoria.deleteMany({ where: { empresaId: IDS.empresaS } });
});

afterAll(async () => {
  await prueba.cerrar();
  await admin.$disconnect();
});

describe('Precio de lista', () => {
  it('un producto nuevo no tiene precio de lista', async () => {
    expect((await ver(IDS.tito)).precioLista).toBeNull();
  });

  it('el Encargado lo pone en soles, con su registro en la auditoría', async () => {
    const { estado, cuerpo } = await cambiarPrecio(IDS.elsa, IDS.productoS, {
      precio: '42.00',
      moneda: 'PEN',
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(productoSchema.parse(cuerpo).precioLista).toEqual({ precio: '42', moneda: 'PEN' });

    expect(await registrosDePrecio()).toEqual([
      {
        valorAnterior: { precioLista: null },
        valorNuevo: { precioLista: 'S/ 42.00' },
        usuarioId: IDS.elsa,
      },
    ]);
    const auditoria = respuestaAuditoriaSchema.parse(
      (await prueba.pedir('/auditoria', { usuario: IDS.sara })).cuerpo,
    );
    expect(auditoria.elementos[0]).toMatchObject({
      tipo: 'cambiar_precio_lista',
      detalle: ['Precio de lista: (vacío) → S/ 42.00'],
    });
  });

  it('guarda hasta 4 decimales exactos, en dólares', async () => {
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '0.9512', moneda: 'USD' });
    expect((await ver(IDS.tito)).precioLista).toEqual({ precio: '0.9512', moneda: 'USD' });
    const fila = await admin.producto.findUniqueOrThrow({ where: { id: IDS.productoS } });
    expect(fila.precioLista?.toFixed()).toBe('0.9512');
  });

  it('cambiar y quitar el precio queda registrado; repetirlo no agrega nada', async () => {
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '42', moneda: 'PEN' });
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '42.0000', moneda: 'PEN' });
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '45.5', moneda: 'PEN' });
    const { estado, cuerpo } = await cambiarPrecio(IDS.sara, IDS.productoS, {
      precio: '',
      moneda: 'PEN',
    });
    expect(estado).toBe(200);
    expect(productoSchema.parse(cuerpo).precioLista).toBeNull();
    expect((await registrosDePrecio()).map((r) => [r.valorAnterior, r.valorNuevo])).toEqual([
      [{ precioLista: null }, { precioLista: 'S/ 42.00' }],
      [{ precioLista: 'S/ 42.00' }, { precioLista: 'S/ 45.50' }],
      [{ precioLista: 'S/ 45.50' }, { precioLista: null }],
    ]);
  });

  it('el Vendedor lo ve en la lista y en la ficha, pero no puede cambiarlo', async () => {
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '42', moneda: 'PEN' });
    const lista = respuestaProductosSchema.parse(
      (await prueba.pedir('/productos', { usuario: IDS.tito })).cuerpo,
    );
    expect(lista.elementos.map((p) => p.precioLista)).toEqual([{ precio: '42', moneda: 'PEN' }]);
    const { estado } = await cambiarPrecio(IDS.tito, IDS.productoS, { precio: '1', moneda: 'PEN' });
    expect(estado).toBe(403);
    expect((await ver(IDS.tito)).precioLista).toEqual({ precio: '42', moneda: 'PEN' });
  });

  it('rechaza precios no válidos sin cambiar nada', async () => {
    for (const cuerpo of [
      { precio: '0', moneda: 'PEN' },
      { precio: '-3', moneda: 'PEN' },
      { precio: '1.23456', moneda: 'PEN' },
      { precio: 'diez', moneda: 'PEN' },
      { precio: '10', moneda: 'EUR' },
      {},
    ]) {
      const { estado } = await cambiarPrecio(IDS.sara, IDS.productoS, cuerpo);
      expect(estado, JSON.stringify(cuerpo)).toBe(400);
    }
    expect((await ver(IDS.sara)).precioLista).toBeNull();
    expect(await registrosDePrecio()).toEqual([]);
  });

  it('editar el producto sin cambiar la unidad conserva el precio', async () => {
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '42', moneda: 'PEN' });
    const { estado } = await prueba.pedir(`/productos/${IDS.productoS}`, {
      usuario: IDS.sara,
      metodo: 'PUT',
      cuerpo: { nombre: 'Ácido ficticio grado alimentario', unidadBase: 'kg' },
    });
    expect(estado).toBe(200);
    expect((await ver(IDS.sara)).precioLista).toEqual({ precio: '42', moneda: 'PEN' });
  });

  it('si cambia la unidad base, el precio se quita y queda el motivo', async () => {
    await cambiarPrecio(IDS.sara, IDS.productoS, { precio: '42', moneda: 'PEN' });
    const { estado, cuerpo } = await prueba.pedir(`/productos/${IDS.productoS}`, {
      usuario: IDS.sara,
      metodo: 'PUT',
      cuerpo: { nombre: 'Ácido ficticio', unidadBase: 'g' },
    });
    expect(estado, JSON.stringify(cuerpo)).toBe(200);
    expect(productoSchema.parse(cuerpo)).toMatchObject({ unidadBase: 'g', precioLista: null });
    expect((await registrosDePrecio()).at(-1)).toMatchObject({
      valorAnterior: { precioLista: 'S/ 42.00' },
      valorNuevo: { precioLista: null, motivo: 'Cambió la unidad base' },
    });
  });

  it('una empresa no ve ni cambia el precio de lista de otra', async () => {
    expect((await prueba.pedir(`/productos/${IDS.productoT}`, { usuario: IDS.sara })).estado).toBe(
      404,
    );
    const { estado } = await cambiarPrecio(IDS.sara, IDS.productoT, { precio: '1', moneda: 'PEN' });
    expect(estado).toBe(404);
    expect((await ver(IDS.tania, IDS.productoT)).precioLista).toEqual({
      precio: '8',
      moneda: 'PEN',
    });
  });

  it('en la base (RLS): la API no puede cambiar el precio de otra empresa', async () => {
    const bd = new BaseDatosService(urlApiPruebas);
    try {
      const cambiados = await bd.enEmpresa({ empresaId: IDS.empresaS, usuarioId: IDS.sara }, (tx) =>
        tx.producto.updateMany({
          where: { id: IDS.productoT },
          data: { precioLista: '1', monedaPrecioLista: 'PEN' },
        }),
      );
      expect(cambiados.count).toBe(0);
    } finally {
      await bd.onModuleDestroy();
    }
  });

  it('la base rechaza un precio sin moneda o en cero', async () => {
    await expect(
      admin.producto.update({ where: { id: IDS.productoS }, data: { precioLista: '5' } }),
    ).rejects.toThrow(/productos_precio_lista_completo/);
    await expect(
      admin.producto.update({
        where: { id: IDS.productoS },
        data: { precioLista: '0', monedaPrecioLista: 'PEN' },
      }),
    ).rejects.toThrow(/productos_precio_lista_positivo/);
  });
});
