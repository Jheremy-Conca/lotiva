import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CODIGO_ROL_ADMINISTRADOR,
  USUARIOS_POR_PAGINA,
  type FiltroUsuarios,
  type Miembro,
  type RespuestaUsuarios,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import { asegurarOtroAdministrador } from '../comun/administradores.js';
import type { Prisma } from '../generated/prisma/client.js';

const CAMPOS_MIEMBRO = {
  id: true,
  activa: true,
  usuario: { select: { id: true, nombre: true, correo: true } },
  rol: { select: { id: true, codigo: true, nombre: true } },
} as const satisfies Prisma.MembresiaSelect;

type FilaMiembro = Prisma.MembresiaGetPayload<{ select: typeof CAMPOS_MIEMBRO }>;

function aMiembro(fila: FilaMiembro): Miembro {
  return {
    usuarioId: fila.usuario.id,
    nombre: fila.usuario.nombre,
    correo: fila.usuario.correo,
    rol: fila.rol,
    activa: fila.activa,
  };
}

@Injectable()
export class UsuariosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Miembros de la empresa activa (activos e inactivos), por nombre. */
  async listar(sesion: SesionValidada, filtro: FiltroUsuarios): Promise<RespuestaUsuarios> {
    const contexto = contextoEmpresa(sesion);
    const busqueda = filtro.busqueda;
    const where: Prisma.MembresiaWhereInput = {
      empresaId: contexto.empresaId,
      ...(busqueda
        ? {
            usuario: {
              OR: [
                { nombre: { contains: busqueda, mode: 'insensitive' } },
                { correo: { contains: busqueda, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.membresia.count({ where }),
        tx.membresia.findMany({
          where,
          select: CAMPOS_MIEMBRO,
          orderBy: [{ usuario: { nombre: 'asc' } }, { usuarioId: 'asc' }],
          skip: (filtro.pagina - 1) * USUARIOS_POR_PAGINA,
          take: USUARIOS_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map(aMiembro),
        total,
        pagina: filtro.pagina,
        porPagina: USUARIOS_POR_PAGINA,
      };
    });
  }

  async cambiarRol(sesion: SesionValidada, usuarioId: string, rolCodigo: string): Promise<Miembro> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscarMiembro(tx, contexto.empresaId, usuarioId);
      const rol = await tx.rol.findUnique({
        where: { empresaId_codigo: { empresaId: contexto.empresaId, codigo: rolCodigo } },
        select: { id: true, codigo: true },
      });
      if (!rol) throw new NotFoundException('Ese rol no existe en esta empresa');
      if (rol.id === actual.rol.id) return aMiembro(actual);

      if (actual.rol.codigo === CODIGO_ROL_ADMINISTRADOR && actual.activa) {
        await asegurarOtroAdministrador(tx, contexto.empresaId, usuarioId);
      }
      const nuevo = await tx.membresia.update({
        where: { id: actual.id },
        data: { rolId: rol.id },
        select: CAMPOS_MIEMBRO,
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'membresia',
          entidadId: actual.id,
          accion: 'cambiar_rol',
          valorAnterior: { rol: actual.rol.codigo },
          valorNuevo: { rol: rol.codigo },
        },
        select: { id: true },
      });
      return aMiembro(nuevo);
    });
  }

  async cambiarActivo(
    sesion: SesionValidada,
    usuarioId: string,
    activa: boolean,
  ): Promise<Miembro> {
    const contexto = contextoEmpresa(sesion);
    if (!activa && usuarioId === contexto.usuarioId) {
      throw new ConflictException('No puedes desactivarte a ti mismo');
    }
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscarMiembro(tx, contexto.empresaId, usuarioId);
      if (actual.activa === activa) return aMiembro(actual);

      if (!activa && actual.rol.codigo === CODIGO_ROL_ADMINISTRADOR) {
        await asegurarOtroAdministrador(tx, contexto.empresaId, usuarioId);
      }
      const nuevo = await tx.membresia.update({
        where: { id: actual.id },
        data: { activa },
        select: CAMPOS_MIEMBRO,
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'membresia',
          entidadId: actual.id,
          accion: activa ? 'reactivar' : 'desactivar',
          valorAnterior: { activa: actual.activa },
          valorNuevo: { activa },
        },
        select: { id: true },
      });
      return aMiembro(nuevo);
    });
  }

  private async buscarMiembro(
    tx: Transaccion,
    empresaId: string,
    usuarioId: string,
  ): Promise<FilaMiembro> {
    const fila = await tx.membresia.findUnique({
      where: { empresaId_usuarioId: { empresaId, usuarioId } },
      select: CAMPOS_MIEMBRO,
    });
    if (!fila) throw new NotFoundException('Esa persona no es miembro de esta empresa');
    return fila;
  }
}
