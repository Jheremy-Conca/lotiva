import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  PRODUCTOS_POR_PAGINA,
  codigoProducto,
  convertir,
  formatearMonto,
  normalizarCantidad,
  type CambioPrecioLista,
  type DatosProducto,
  type Moneda,
  type PrecioLista,
  type FiltroProductos,
  type Producto,
  type ProductoResumen,
  type RespuestaProductos,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import type { Prisma } from '../generated/prisma/client.js';
import { siguienteNumero } from './numeracion.js';

const CAMPOS_RESUMEN = {
  id: true,
  codigo: true,
  nombre: true,
  unidadBase: true,
  precioLista: true,
  monedaPrecioLista: true,
  activo: true,
  categoria: { select: { id: true, nombre: true } },
  _count: { select: { presentaciones: true } },
} as const satisfies Prisma.ProductoSelect;

export const CAMPOS_PRODUCTO = {
  id: true,
  codigo: true,
  nombre: true,
  unidadBase: true,
  precioLista: true,
  monedaPrecioLista: true,
  activo: true,
  categoria: { select: { id: true, nombre: true } },
  presentaciones: {
    select: { id: true, nombre: true, cantidad: true, unidad: true },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.ProductoSelect;

type FilaResumen = Prisma.ProductoGetPayload<{ select: typeof CAMPOS_RESUMEN }>;
type FilaProducto = Prisma.ProductoGetPayload<{ select: typeof CAMPOS_PRODUCTO }>;

function aPrecioLista(fila: {
  precioLista: Prisma.Decimal | null;
  monedaPrecioLista: string | null;
}): PrecioLista | null {
  if (fila.precioLista === null || fila.monedaPrecioLista === null) return null;
  // toFixed() evita la notación científica; luego se quitan los ceros de sobra.
  return {
    precio: normalizarCantidad(fila.precioLista.toFixed()),
    moneda: fila.monedaPrecioLista as Moneda,
  };
}

/** Cómo queda el precio de lista en la auditoría: "S/ 2.80" o null. */
export function fotoPrecioLista(precio: PrecioLista | null): { precioLista: string | null } {
  return { precioLista: precio ? formatearMonto(precio.precio, precio.moneda) : null };
}

/**
 * El precio de lista es por la unidad base: si esta cambia, el precio deja de valer
 * y se quita, con su registro en la auditoría.
 */
export async function quitarPrecioSiCambiaUnidad(
  tx: Transaccion,
  contexto: ContextoSesion,
  actual: Producto,
  unidadNueva: Unidad,
): Promise<void> {
  if (actual.precioLista === null || actual.unidadBase === unidadNueva) return;
  await tx.producto.update({
    where: { id: actual.id },
    data: { precioLista: null, monedaPrecioLista: null },
    select: { id: true },
  });
  await tx.auditoria.create({
    data: {
      ...contexto,
      entidad: 'producto',
      entidadId: actual.id,
      accion: 'cambiar_precio_lista',
      valorAnterior: fotoPrecioLista(actual.precioLista),
      valorNuevo: { ...fotoPrecioLista(null), motivo: 'Cambió la unidad base' },
    },
    select: { id: true },
  });
}

function aResumen(fila: FilaResumen): ProductoResumen {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    categoria: fila.categoria,
    unidadBase: fila.unidadBase as Unidad,
    presentaciones: fila._count.presentaciones,
    activo: fila.activo,
    precioLista: aPrecioLista(fila),
  };
}

export function aProducto(fila: FilaProducto): Producto {
  const unidadBase = fila.unidadBase as Unidad;
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    categoria: fila.categoria,
    unidadBase,
    activo: fila.activo,
    precioLista: aPrecioLista(fila),
    presentaciones: fila.presentaciones.map((presentacion) => {
      // toFixed() evita la notación científica; luego se quitan los ceros de sobra.
      const cantidad = normalizarCantidad(presentacion.cantidad.toFixed());
      const unidad = presentacion.unidad as Unidad;
      return {
        id: presentacion.id,
        nombre: presentacion.nombre,
        cantidad,
        unidad,
        cantidadBase: convertir(cantidad, unidad, unidadBase),
      };
    }),
  };
}

/** Cómo queda el producto en la auditoría, en textos. */
export function fotoAuditoria(producto: Producto) {
  return {
    codigo: producto.codigo,
    nombre: producto.nombre,
    categoria: producto.categoria?.nombre ?? null,
    unidadBase: producto.unidadBase,
    presentaciones: producto.presentaciones
      .map((p) => `${p.nombre}: ${p.cantidad} ${p.unidad}`)
      .join('; '),
  };
}

@Injectable()
export class ProductosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Productos de la empresa activa, por nombre. */
  async listar(sesion: SesionValidada, filtro: FiltroProductos): Promise<RespuestaProductos> {
    const contexto = contextoEmpresa(sesion);
    const { busqueda } = filtro;
    const where: Prisma.ProductoWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado === 'todos' ? {} : { activo: filtro.estado === 'activos' }),
      ...(filtro.categoriaId ? { categoriaId: filtro.categoriaId } : {}),
      ...(busqueda
        ? {
            OR: [
              { nombre: { contains: busqueda, mode: 'insensitive' } },
              { codigo: { contains: busqueda, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.producto.count({ where }),
        tx.producto.findMany({
          where,
          select: CAMPOS_RESUMEN,
          orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
          skip: (filtro.pagina - 1) * PRODUCTOS_POR_PAGINA,
          take: PRODUCTOS_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map(aResumen),
        total,
        pagina: filtro.pagina,
        porPagina: PRODUCTOS_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Producto> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aProducto(await this.buscar(tx, id)));
  }

  async crear(sesion: SesionValidada, datos: DatosProducto): Promise<Producto> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      if (datos.categoriaId) await this.asegurarCategoria(tx, datos.categoriaId);
      const codigo = codigoProducto(await siguienteNumero(tx, contexto.empresaId, 'producto'));
      const { id } = await tx.producto.create({
        data: {
          empresaId: contexto.empresaId,
          codigo,
          nombre: datos.nombre,
          categoriaId: datos.categoriaId,
          unidadBase: datos.unidadBase,
        },
        select: { id: true },
      });
      await this.guardarPresentaciones(tx, contexto.empresaId, id, datos);
      const producto = aProducto(await this.buscar(tx, id));
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'producto',
          entidadId: id,
          accion: 'crear_producto',
          valorNuevo: fotoAuditoria(producto),
        },
        select: { id: true },
      });
      return producto;
    });
  }

  async editar(sesion: SesionValidada, id: string, datos: DatosProducto): Promise<Producto> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aProducto(await this.buscar(tx, id, true));
      if (datos.categoriaId && datos.categoriaId !== actual.categoria?.id) {
        await this.asegurarCategoria(tx, datos.categoriaId);
      }
      await quitarPrecioSiCambiaUnidad(tx, contexto, actual, datos.unidadBase);
      await tx.producto.update({
        where: { id },
        data: {
          nombre: datos.nombre,
          categoriaId: datos.categoriaId,
          unidadBase: datos.unidadBase,
        },
        select: { id: true },
      });
      await tx.presentacion.deleteMany({
        where: { empresaId: contexto.empresaId, productoId: id },
      });
      await this.guardarPresentaciones(tx, contexto.empresaId, id, datos);
      const producto = aProducto(await this.buscar(tx, id));

      const [anterior, nuevo] = diferencias(fotoAuditoria(actual), fotoAuditoria(producto));
      if (Object.keys(nuevo).length > 0) {
        await tx.auditoria.create({
          data: {
            ...contexto,
            entidad: 'producto',
            entidadId: id,
            accion: 'editar_producto',
            valorAnterior: anterior,
            valorNuevo: nuevo,
          },
          select: { id: true },
        });
      }
      return producto;
    });
  }

  async cambiarActivo(sesion: SesionValidada, id: string, activo: boolean): Promise<Producto> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id, true);
      if (actual.activo === activo) return aProducto(actual);
      await tx.producto.update({ where: { id }, data: { activo }, select: { id: true } });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'producto',
          entidadId: id,
          accion: activo ? 'reactivar' : 'desactivar',
          valorAnterior: { activo: actual.activo },
          valorNuevo: { activo },
        },
        select: { id: true },
      });
      return aProducto(await this.buscar(tx, id));
    });
  }

  /** Pone, cambia o quita el precio de lista. Si no cambia, no deja registro. */
  async cambiarPrecioLista(
    sesion: SesionValidada,
    id: string,
    cambio: CambioPrecioLista,
  ): Promise<Producto> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aProducto(await this.buscar(tx, id, true));
      const anterior = fotoPrecioLista(actual.precioLista);
      const nuevo = fotoPrecioLista(cambio);
      if (anterior.precioLista === nuevo.precioLista) return actual;
      await tx.producto.update({
        where: { id },
        data: { precioLista: cambio?.precio ?? null, monedaPrecioLista: cambio?.moneda ?? null },
        select: { id: true },
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'producto',
          entidadId: id,
          accion: 'cambiar_precio_lista',
          valorAnterior: anterior,
          valorNuevo: nuevo,
        },
        select: { id: true },
      });
      return aProducto(await this.buscar(tx, id));
    });
  }

  /** Busca el producto en la empresa actual. Con `bloquear`, lo reserva hasta terminar. */
  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<FilaProducto> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.productos WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.producto.findUnique({ where: { id }, select: CAMPOS_PRODUCTO });
    if (!fila) throw new NotFoundException('Ese producto no existe en esta empresa');
    return fila;
  }

  /** Solo se asignan categorías activas de la misma empresa. */
  private async asegurarCategoria(tx: Transaccion, categoriaId: string): Promise<void> {
    const categoria = await tx.categoria.findUnique({
      where: { id: categoriaId },
      select: { activa: true },
    });
    if (!categoria?.activa) {
      throw new BadRequestException('La categoría elegida no existe o está desactivada');
    }
  }

  private async guardarPresentaciones(
    tx: Transaccion,
    empresaId: string,
    productoId: string,
    datos: DatosProducto,
  ): Promise<void> {
    if (datos.presentaciones.length === 0) return;
    await tx.presentacion.createMany({
      data: datos.presentaciones.map((presentacion, orden) => ({
        empresaId,
        productoId,
        orden,
        ...presentacion,
      })),
    });
  }
}
