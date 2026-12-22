import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CODIGO_ROL_ADMINISTRADOR,
  PERMISOS_SOLO_ADMINISTRADOR,
  ROLES_BASE,
  type Permiso,
  type RolConPermisos,
} from '@lotiva/shared';
import { permisosDelRol } from '../auth/sesion.service.js';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';

const ORDEN_BASE: readonly string[] = Object.keys(ROLES_BASE);

function posicion(codigo: string): number {
  const indice = ORDEN_BASE.indexOf(codigo);
  return indice === -1 ? ORDEN_BASE.length : indice;
}

@Injectable()
export class RolesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada): Promise<RolConPermisos[]> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const roles = await tx.rol.findMany({
        where: { empresaId: contexto.empresaId },
        select: { id: true, codigo: true, nombre: true, permisos: { select: { permiso: true } } },
      });
      return roles
        .sort((a, b) => posicion(a.codigo) - posicion(b.codigo) || a.nombre.localeCompare(b.nombre))
        .map((rol) => ({
          id: rol.id,
          codigo: rol.codigo,
          nombre: rol.nombre,
          permisos: permisosDelRol(
            rol.codigo,
            rol.permisos.map((p) => p.permiso),
          ),
          editable: rol.codigo !== CODIGO_ROL_ADMINISTRADOR,
        }));
    });
  }

  /** Reemplaza los permisos de un rol. El Administrador no se puede cambiar. */
  async cambiarPermisos(
    sesion: SesionValidada,
    rolId: string,
    permisos: Permiso[],
  ): Promise<RolConPermisos> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const rol = await this.bloquearRol(tx, rolId);
      if (rol.codigo === CODIGO_ROL_ADMINISTRADOR) {
        throw new ConflictException('Los permisos del Administrador no se pueden cambiar');
      }
      if (permisos.some((permiso) => PERMISOS_SOLO_ADMINISTRADOR.includes(permiso))) {
        throw new ConflictException('Ese permiso es solo del Administrador');
      }
      const guardados = await tx.rolPermiso.findMany({
        where: { rolId },
        select: { permiso: true },
      });
      const anteriores = permisosDelRol(
        rol.codigo,
        guardados.map((p) => p.permiso),
      );
      const respuesta = { ...rol, permisos, editable: true };
      if (anteriores.join() === permisos.join()) return respuesta;

      await tx.rolPermiso.deleteMany({ where: { rolId, permiso: { notIn: permisos } } });
      await tx.rolPermiso.createMany({
        data: permisos.map((permiso) => ({ empresaId: contexto.empresaId, rolId, permiso })),
        skipDuplicates: true,
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'rol',
          entidadId: rolId,
          accion: 'cambiar_permisos',
          valorAnterior: { permisos: anteriores },
          valorNuevo: { permisos },
        },
        select: { id: true },
      });
      return respuesta;
    });
  }

  /** Lee el rol y lo bloquea hasta el fin de la transacción (cambios simultáneos van en fila). */
  private async bloquearRol(
    tx: Transaccion,
    rolId: string,
  ): Promise<{ id: string; codigo: string; nombre: string }> {
    const [rol] = await tx.$queryRaw<{ id: string; codigo: string; nombre: string }[]>`
      SELECT id, codigo, nombre FROM lotiva.roles WHERE id = ${rolId}::uuid FOR UPDATE`;
    if (!rol) throw new NotFoundException('Ese rol no existe en esta empresa');
    return rol;
  }
}
