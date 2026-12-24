import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  MOVIMIENTOS_POR_PAGINA,
  normalizarCantidad,
  numeroAjuste,
  numeroDespacho,
  numeroFraccionamiento,
  numeroRecepcion,
  numeroTransferencia,
  periodoEnLima,
  type FiltroKardex,
  type MovimientoKardex,
  type RespuestaKardex,
  type TipoMovimiento,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';

const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());

/** Kardex de un producto (paso 4f). Solo lee: los movimientos son inmutables. */
@Injectable()
export class KardexService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroKardex): Promise<RespuestaKardex> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    const periodo = periodoEnLima(filtro.desde, filtro.hasta);
    const where: Prisma.MovimientoWhereInput = {
      empresaId: contexto.empresaId,
      productoId: filtro.productoId,
      ...(filtro.almacenId ? { almacenId: filtro.almacenId } : {}),
      ...(filtro.lote ? { lote: { codigo: filtro.lote } } : {}),
      ...(filtro.tipo ? { tipo: filtro.tipo } : {}),
      ...(filtro.desde || filtro.hasta ? { fecha: periodo } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const producto = await tx.producto.findFirst({
        where: { id: filtro.productoId, empresaId: contexto.empresaId },
        select: { id: true, codigo: true, nombre: true, unidadBase: true },
      });
      if (!producto) throw new NotFoundException('Ese producto no existe en esta empresa');
      const [total, filas] = await Promise.all([
        tx.movimiento.count({ where }),
        tx.movimiento.findMany({
          where,
          select: {
            id: true,
            fecha: true,
            tipo: true,
            cantidad: true,
            saldoLote: true,
            saldoProducto: true,
            costoUnitario: true,
            costoTotal: true,
            costoPromedio: true,
            motivo: true,
            almacen: { select: { id: true, nombre: true } },
            lote: { select: { codigo: true, vencimiento: true } },
            usuario: { select: { nombre: true } },
            recepcion: { select: { id: true, correlativo: true } },
            ajuste: { select: { id: true, correlativo: true } },
            transferencia: { select: { id: true, correlativo: true } },
            fraccionamiento: { select: { id: true, correlativo: true } },
            despacho: { select: { id: true, correlativo: true } },
          },
          orderBy: { secuencia: 'desc' },
          skip: (filtro.pagina - 1) * MOVIMIENTOS_POR_PAGINA,
          take: MOVIMIENTOS_POR_PAGINA,
        }),
      ]);
      return {
        producto: {
          id: producto.id,
          codigo: producto.codigo,
          descripcion: producto.nombre,
          unidad: producto.unidadBase as Unidad,
        },
        elementos: filas.map((fila): MovimientoKardex => {
          return {
            id: fila.id,
            fecha: fila.fecha.toISOString(),
            tipo: fila.tipo as TipoMovimiento,
            almacen: fila.almacen,
            lote: {
              codigo: fila.lote.codigo,
              vencimiento: fila.lote.vencimiento?.toISOString().slice(0, 10) ?? null,
            },
            cantidad: texto(fila.cantidad),
            saldoLote: texto(fila.saldoLote),
            saldoProducto: texto(fila.saldoProducto),
            costoUnitario: verCostos ? fila.costoUnitario.toFixed(4) : null,
            costoTotal: verCostos ? fila.costoTotal.toFixed(2) : null,
            costoPromedio: verCostos ? fila.costoPromedio.toFixed(4) : null,
            documento: documento(fila),
            usuario: fila.usuario.nombre,
            motivo: fila.motivo,
          };
        }),
        total,
        pagina: filtro.pagina,
        porPagina: MOVIMIENTOS_POR_PAGINA,
      };
    });
  }
}

type Documento = { id: string; correlativo: number } | null;

/** Cada movimiento viene de un solo documento (lo asegura la base de datos). */
function documento(fila: {
  recepcion: Documento;
  ajuste: Documento;
  transferencia: Documento;
  fraccionamiento: Documento;
  despacho: Documento;
}): MovimientoKardex['documento'] {
  if (fila.recepcion) {
    return {
      tipo: 'recepcion',
      id: fila.recepcion.id,
      numero: numeroRecepcion(fila.recepcion.correlativo),
    };
  }
  if (fila.ajuste) {
    return { tipo: 'ajuste', id: fila.ajuste.id, numero: numeroAjuste(fila.ajuste.correlativo) };
  }
  if (fila.transferencia) {
    return {
      tipo: 'transferencia',
      id: fila.transferencia.id,
      numero: numeroTransferencia(fila.transferencia.correlativo),
    };
  }
  if (fila.fraccionamiento) {
    return {
      tipo: 'fraccionamiento',
      id: fila.fraccionamiento.id,
      numero: numeroFraccionamiento(fila.fraccionamiento.correlativo),
    };
  }
  if (fila.despacho) {
    return {
      tipo: 'despacho',
      id: fila.despacho.id,
      numero: numeroDespacho(fila.despacho.correlativo),
    };
  }
  throw new Error('Movimiento sin documento');
}
