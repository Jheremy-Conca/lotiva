import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  AVISOS_POR_PAGINA,
  diaEnLima,
  type AtencionAviso,
  type Aviso,
  type FiltroAvisos,
  type RespuestaAvisos,
  type TipoAviso,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { leerOpcionesVentas } from '../empresa/opciones-ventas.js';
import { Prisma } from '../generated/prisma/client.js';

interface FilaAviso {
  tipo: TipoAviso;
  id: string;
  cliente: string;
  detalle: string;
  vendedor: string;
  desde: string;
  dias: number;
}

/**
 * Avisos de la persona (decisión 0016). Se calculan en cada consulta, así que nunca se
 * repiten y desaparecen solos al atender lo que los causó:
 * - Cliente sin atender: su solicitud sigue "por cotizar" N días después de registrarla.
 * - Proforma sin respuesta: emitida hace N días, sin pedido, sin anular y sin cerrar su
 *   solicitud.
 * - Descuento por aprobar: borrador de otro vendedor con un descuento sobre el tope (solo
 *   para quien puede aprobarlo).
 * Los dos primeros también se pueden marcar como atendidos a mano y ya no vuelven.
 */
@Injectable()
export class AvisosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroAvisos): Promise<RespuestaAvisos> {
    const contexto = contextoEmpresa(sesion);
    const permisos = sesion.permisos;
    return this.bd.enEmpresa(contexto, async (tx) => {
      const opciones = await leerOpcionesVentas(tx, contexto.empresaId);
      const hoy = diaEnLima(new Date());
      const empresa = Prisma.sql`${contexto.empresaId}::uuid`;
      const yo = Prisma.sql`${contexto.usuarioId}::uuid`;
      const dia = (columna: Prisma.Sql) =>
        Prisma.sql`(${columna} AT TIME ZONE 'America/Lima')::date`;
      const atendido = (tipo: TipoAviso, columna: Prisma.Sql) => Prisma.sql`
        NOT EXISTS (SELECT 1 FROM lotiva.avisos_atendidos a
                     WHERE a.empresa_id = ${empresa} AND a.tipo = ${tipo} AND a.entidad_id = ${columna})`;
      const numero = Prisma.sql`p.serie || '-' || lpad(p.correlativo::text, 8, '0')`;

      const avisos = Prisma.sql`
        SELECT 'cliente_sin_atender' AS tipo, s.id, c.nombre AS cliente, s.mensaje AS detalle,
               u.nombre AS vendedor, ${dia(Prisma.sql`s.creada_en`)} AS desde
          FROM lotiva.solicitudes s
          JOIN lotiva.clientes c ON c.empresa_id = s.empresa_id AND c.id = s.cliente_id
          JOIN lotiva.usuarios u ON u.id = s.vendedor_id
         WHERE ${permisos.includes('solicitudes.usar')}
           AND s.empresa_id = ${empresa} AND s.vendedor_id = ${yo} AND s.estado = 'por_cotizar'
           AND ${dia(Prisma.sql`s.creada_en`)} <= ${hoy}::date - ${opciones.diasAvisoSolicitud}::int
           AND ${atendido('cliente_sin_atender', Prisma.sql`s.id`)}
        UNION ALL
        SELECT 'proforma_sin_respuesta', p.id, p.cliente_nombre, ${numero}, u.nombre,
               ${dia(Prisma.sql`p.emitida_en`)}
          FROM lotiva.proformas p
          JOIN lotiva.usuarios u ON u.id = p.vendedor_id
         WHERE ${permisos.includes('proformas.crear')}
           AND p.empresa_id = ${empresa} AND p.vendedor_id = ${yo}
           AND p.estado IN ('emitida', 'enviada') AND p.emitida_en IS NOT NULL
           AND ${dia(Prisma.sql`p.emitida_en`)} <= ${hoy}::date - ${opciones.diasAvisoProforma}::int
           AND NOT EXISTS (SELECT 1 FROM lotiva.solicitudes s
                            WHERE s.empresa_id = ${empresa} AND s.proforma_id = p.id
                              AND s.estado IN ('ganada', 'perdida'))
           AND ${atendido('proforma_sin_respuesta', Prisma.sql`p.id`)}
        UNION ALL
        SELECT 'descuento_por_aprobar', p.id, p.cliente_nombre, ${numero}, u.nombre,
               ${dia(Prisma.sql`p.actualizado_en`)}
          FROM lotiva.proformas p
          JOIN lotiva.usuarios u ON u.id = p.vendedor_id
         WHERE ${permisos.includes('proformas.aprobar_descuentos')}
           AND p.empresa_id = ${empresa} AND p.vendedor_id <> ${yo} AND p.estado = 'borrador'
           AND p.descuento_maximo > ${opciones.topeDescuento}::numeric
           AND p.descuento_aprobado_por_id IS NULL`;

      const [conteo] = await tx.$queryRaw<[{ total: number }]>`
        SELECT count(*)::int AS total FROM (${avisos}) AS avisos`;
      const filas = await tx.$queryRaw<FilaAviso[]>`
        SELECT tipo, id::text AS id, cliente, detalle, vendedor, desde::text AS desde,
               (${hoy}::date - desde)::int AS dias
          FROM (${avisos}) AS avisos
         ORDER BY desde, tipo, id
         LIMIT ${AVISOS_POR_PAGINA} OFFSET ${(filtro.pagina - 1) * AVISOS_POR_PAGINA}`;
      return {
        elementos: filas.map((f): Aviso => ({ ...f })),
        total: conteo.total,
        pagina: filtro.pagina,
        porPagina: AVISOS_POR_PAGINA,
      };
    });
  }

  /**
   * Marca un aviso propio como atendido (el cliente respondió por otro medio). No vuelve a
   * salir. Repetirlo no hace nada.
   */
  async atender(sesion: SesionValidada, datos: AtencionAviso): Promise<void> {
    const contexto = contextoEmpresa(sesion);
    await this.bd.enEmpresa(contexto, async (tx) => {
      const propio =
        datos.tipo === 'cliente_sin_atender'
          ? sesion.permisos.includes('solicitudes.usar') &&
            (await tx.solicitud.count({
              where: {
                id: datos.id,
                empresaId: contexto.empresaId,
                vendedorId: contexto.usuarioId,
              },
            })) > 0
          : sesion.permisos.includes('proformas.crear') &&
            (await tx.proforma.count({
              where: {
                id: datos.id,
                empresaId: contexto.empresaId,
                vendedorId: contexto.usuarioId,
              },
            })) > 0;
      if (!propio) throw new NotFoundException('Ese aviso no existe');
      await tx.avisoAtendido.upsert({
        where: {
          empresaId_tipo_entidadId: {
            empresaId: contexto.empresaId,
            tipo: datos.tipo,
            entidadId: datos.id,
          },
        },
        create: {
          empresaId: contexto.empresaId,
          tipo: datos.tipo,
          entidadId: datos.id,
          atendidoPorId: contexto.usuarioId,
        },
        update: {},
        select: { id: true },
      });
    });
  }
}
