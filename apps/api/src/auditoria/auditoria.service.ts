import { Inject, Injectable } from '@nestjs/common';
import {
  AUDITORIA_POR_PAGINA,
  inicioDelDiaEnLima,
  numeroOrdenCompra,
  numeroRecepcion,
  numeroAjuste,
  numeroTransferencia,
  numeroFraccionamiento,
  numeroPedido,
  ETIQUETAS_TIPOS_AJUSTE,
  type TipoAjuste,
  numeroProforma,
  type FiltroAuditoria,
  type RespuestaAuditoria,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { describirCambio } from './describir.js';

const UN_DIA_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuditoriaService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Registros de la empresa activa, del más nuevo al más antiguo. */
  async listar(sesion: SesionValidada, filtro: FiltroAuditoria): Promise<RespuestaAuditoria> {
    const contexto = contextoEmpresa(sesion);
    const fecha: Prisma.DateTimeFilter = {
      ...(filtro.desde ? { gte: inicioDelDiaEnLima(filtro.desde) } : {}),
      // "Hasta" incluye todo ese día: corta al inicio del día siguiente.
      ...(filtro.hasta
        ? { lt: new Date(inicioDelDiaEnLima(filtro.hasta).getTime() + UN_DIA_MS) }
        : {}),
    };
    const where: Prisma.AuditoriaWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.desde || filtro.hasta ? { fecha } : {}),
      ...(filtro.usuarioId ? { usuarioId: filtro.usuarioId } : {}),
      ...(filtro.tipo ? { accion: filtro.tipo } : {}),
    };

    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas, autores, roles] = await Promise.all([
        tx.auditoria.count({ where }),
        tx.auditoria.findMany({
          where,
          select: {
            id: true,
            fecha: true,
            entidad: true,
            entidadId: true,
            accion: true,
            valorAnterior: true,
            valorNuevo: true,
            usuario: { select: { id: true, nombre: true } },
          },
          orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
          skip: (filtro.pagina - 1) * AUDITORIA_POR_PAGINA,
          take: AUDITORIA_POR_PAGINA,
        }),
        tx.usuario.findMany({
          where: { auditoria: { some: { empresaId: contexto.empresaId } } },
          select: { id: true, nombre: true },
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
        }),
        tx.rol.findMany({
          where: { empresaId: contexto.empresaId },
          select: { id: true, codigo: true, nombre: true },
        }),
      ]);

      // A quién se le hizo cada cambio: la persona de la membresía o el rol.
      const idsMembresias = filas.filter((f) => f.entidad === 'membresia').map((f) => f.entidadId);
      const membresias = idsMembresias.length
        ? await tx.membresia.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsMembresias)] } },
            select: { id: true, usuario: { select: { nombre: true } } },
          })
        : [];
      const personas = new Map(membresias.map((m) => [m.id, m.usuario.nombre]));
      const idsClientes = filas.filter((f) => f.entidad === 'cliente').map((f) => f.entidadId);
      const clientes = idsClientes.length
        ? await tx.cliente.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsClientes)] } },
            select: { id: true, nombre: true },
          })
        : [];
      const nombresClientes = new Map(clientes.map((c) => [c.id, c.nombre]));
      const idsProductos = filas.filter((f) => f.entidad === 'producto').map((f) => f.entidadId);
      const productos = idsProductos.length
        ? await tx.producto.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsProductos)] } },
            select: { id: true, codigo: true, nombre: true },
          })
        : [];
      const nombresProductos = new Map(productos.map((p) => [p.id, `${p.codigo} ${p.nombre}`]));
      const idsProformas = filas.filter((f) => f.entidad === 'proforma').map((f) => f.entidadId);
      const proformas = idsProformas.length
        ? await tx.proforma.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsProformas)] } },
            select: { id: true, serie: true, correlativo: true, clienteNombre: true },
          })
        : [];
      const nombresProformas = new Map(
        proformas.map((p) => [
          p.id,
          `${numeroProforma(p.serie, p.correlativo)} ${p.clienteNombre}`,
        ]),
      );
      const idsAlmacenes = filas.filter((f) => f.entidad === 'almacen').map((f) => f.entidadId);
      const almacenes = idsAlmacenes.length
        ? await tx.almacen.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsAlmacenes)] } },
            select: { id: true, nombre: true },
          })
        : [];
      const idsProveedores = filas.filter((f) => f.entidad === 'proveedor').map((f) => f.entidadId);
      const proveedores = idsProveedores.length
        ? await tx.proveedor.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsProveedores)] } },
            select: { id: true, nombre: true },
          })
        : [];
      const idsOrdenes = filas.filter((f) => f.entidad === 'orden_compra').map((f) => f.entidadId);
      const ordenes = idsOrdenes.length
        ? await tx.ordenCompra.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsOrdenes)] } },
            select: { id: true, correlativo: true, proveedorNombre: true },
          })
        : [];
      const idsRecepciones = filas.filter((f) => f.entidad === 'recepcion').map((f) => f.entidadId);
      const recepciones = idsRecepciones.length
        ? await tx.recepcion.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsRecepciones)] } },
            select: { id: true, correlativo: true, proveedorNombre: true },
          })
        : [];
      const idsAjustes = filas.filter((f) => f.entidad === 'ajuste').map((f) => f.entidadId);
      const ajustes = idsAjustes.length
        ? await tx.ajuste.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsAjustes)] } },
            select: { id: true, correlativo: true, tipo: true },
          })
        : [];
      const idsTransferencias = filas
        .filter((f) => f.entidad === 'transferencia')
        .map((f) => f.entidadId);
      const transferencias = idsTransferencias.length
        ? await tx.transferencia.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsTransferencias)] } },
            select: {
              id: true,
              correlativo: true,
              origen: { select: { nombre: true } },
              destino: { select: { nombre: true } },
            },
          })
        : [];
      const idsFraccionamientos = filas
        .filter((f) => f.entidad === 'fraccionamiento')
        .map((f) => f.entidadId);
      const fraccionamientos = idsFraccionamientos.length
        ? await tx.fraccionamiento.findMany({
            where: {
              empresaId: contexto.empresaId,
              id: { in: [...new Set(idsFraccionamientos)] },
            },
            select: { id: true, correlativo: true, codigo: true, descripcion: true },
          })
        : [];
      const idsPedidos = filas.filter((f) => f.entidad === 'pedido').map((f) => f.entidadId);
      const pedidos = idsPedidos.length
        ? await tx.pedido.findMany({
            where: { empresaId: contexto.empresaId, id: { in: [...new Set(idsPedidos)] } },
            select: { id: true, correlativo: true, clienteNombre: true },
          })
        : [];
      const otros = new Map([
        ...pedidos.map((p): [string, string] => [
          p.id,
          `${numeroPedido(p.correlativo)} ${p.clienteNombre}`,
        ]),
        ...fraccionamientos.map((f): [string, string] => [
          f.id,
          `${numeroFraccionamiento(f.correlativo)} ${f.codigo} ${f.descripcion}`,
        ]),
        ...transferencias.map((t): [string, string] => [
          t.id,
          `${numeroTransferencia(t.correlativo)} ${t.origen.nombre} → ${t.destino.nombre}`,
        ]),
        ...ajustes.map((a): [string, string] => [
          a.id,
          `${numeroAjuste(a.correlativo)} ${ETIQUETAS_TIPOS_AJUSTE[a.tipo as TipoAjuste]}`,
        ]),
        ...recepciones.map((r): [string, string] => [
          r.id,
          `${numeroRecepcion(r.correlativo)} ${r.proveedorNombre}`,
        ]),
        ...ordenes.map((o): [string, string] => [
          o.id,
          `${numeroOrdenCompra(o.correlativo)} ${o.proveedorNombre}`,
        ]),
        ...almacenes.map((a): [string, string] => [a.id, a.nombre]),
        ...proveedores.map((p): [string, string] => [p.id, p.nombre]),
      ]);
      const rolesPorId = new Map(roles.map((r) => [r.id, r.nombre]));
      const rolesPorCodigo = new Map(roles.map((r) => [r.codigo, r.nombre]));
      const empresa = filas.some((f) => f.entidad === 'empresa')
        ? await tx.empresa.findUnique({
            where: { id: contexto.empresaId },
            select: { razonSocial: true, nombreComercial: true },
          })
        : null;
      const nombreEmpresa = empresa ? (empresa.nombreComercial ?? empresa.razonSocial) : undefined;

      return {
        elementos: filas.map((fila) => ({
          id: fila.id,
          fecha: fila.fecha.toISOString(),
          autor: fila.usuario,
          tipo: fila.accion,
          objetivo:
            (fila.entidad === 'membresia'
              ? personas.get(fila.entidadId)
              : fila.entidad === 'rol'
                ? rolesPorId.get(fila.entidadId)
                : fila.entidad === 'empresa'
                  ? nombreEmpresa
                  : fila.entidad === 'cliente'
                    ? nombresClientes.get(fila.entidadId)
                    : fila.entidad === 'producto'
                      ? nombresProductos.get(fila.entidadId)
                      : fila.entidad === 'proforma'
                        ? nombresProformas.get(fila.entidadId)
                        : fila.entidad === 'almacen' ||
                            fila.entidad === 'proveedor' ||
                            fila.entidad === 'orden_compra' ||
                            fila.entidad === 'recepcion' ||
                            fila.entidad === 'ajuste' ||
                            fila.entidad === 'transferencia' ||
                            fila.entidad === 'fraccionamiento' ||
                            fila.entidad === 'pedido'
                          ? otros.get(fila.entidadId)
                          : undefined) ?? null,
          detalle: describirCambio(
            fila.accion,
            fila.valorAnterior,
            fila.valorNuevo,
            rolesPorCodigo,
          ),
        })),
        total,
        pagina: filtro.pagina,
        porPagina: AUDITORIA_POR_PAGINA,
        autores,
      };
    });
  }
}
