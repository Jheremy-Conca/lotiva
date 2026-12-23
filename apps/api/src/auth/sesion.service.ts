import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import {
  CODIGO_ROL_ADMINISTRADOR,
  PERMISOS,
  PERMISOS_SOLO_ADMINISTRADOR,
  type Permiso,
} from '@lotiva/shared';
import { BaseDatosService } from '../base-datos/base-datos.service.js';
import { idDeLogo } from '../empresa/logo.js';
import type { SesionValidada } from './sesion.js';

const CAMPOS_EMPRESA = {
  id: true,
  razonSocial: true,
  nombreComercial: true,
  logoRuta: true,
} as const;

@Injectable()
export class SesionService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /**
   * Arma la sesión de un usuario ya autenticado: sus empresas, la empresa
   * activa y los permisos de su rol en ella. Devuelve null si la persona no
   * está registrada en el sistema.
   */
  async cargar(usuarioId: string): Promise<SesionValidada | null> {
    const datos = await this.bd.comoUsuario(usuarioId, async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id: usuarioId },
        select: { id: true, nombre: true, correo: true, empresaActivaId: true },
      });
      if (!usuario) return null;
      const membresias = await tx.membresia.findMany({
        where: { usuarioId, activa: true, empresa: { activa: true } },
        select: { empresa: { select: CAMPOS_EMPRESA } },
        orderBy: { empresa: { razonSocial: 'asc' } },
      });
      return { usuario, empresas: membresias.map((m) => m.empresa) };
    });
    if (!datos) return null;

    const { empresaActivaId, ...usuario } = datos.usuario;
    const empresas = datos.empresas.map(({ id, razonSocial, nombreComercial }) => ({
      id,
      razonSocial,
      nombreComercial,
    }));
    // La empresa activa debe ser una donde la persona sigue siendo miembro.
    // Si no eligió ninguna y solo tiene una, se usa esa.
    const activa =
      datos.empresas.find((empresa) => empresa.id === empresaActivaId) ??
      (datos.empresas.length === 1 ? datos.empresas[0] : undefined);
    if (!activa) return { usuario, empresas, empresaActiva: null, permisos: [] };

    const rol = await this.bd.enEmpresa({ empresaId: activa.id, usuarioId }, async (tx) => {
      const membresia = await tx.membresia.findUniqueOrThrow({
        where: { empresaId_usuarioId: { empresaId: activa.id, usuarioId } },
        select: { rol: { select: { codigo: true, nombre: true, permisos: true } } },
      });
      return membresia.rol;
    });

    return {
      usuario,
      empresas,
      empresaActiva: {
        id: activa.id,
        razonSocial: activa.razonSocial,
        nombreComercial: activa.nombreComercial,
        logoId: idDeLogo(activa.logoRuta),
        rol: { codigo: rol.codigo, nombre: rol.nombre },
      },
      permisos: permisosDelRol(
        rol.codigo,
        rol.permisos.map((p) => p.permiso),
      ),
    };
  }

  /** Cambia la empresa activa. Solo a una donde la persona es miembro activo. */
  async cambiarEmpresaActiva(usuarioId: string, empresaId: string): Promise<void> {
    await this.bd.comoUsuario(usuarioId, async (tx) => {
      const membresia = await tx.membresia.findFirst({
        where: { usuarioId, empresaId, activa: true, empresa: { activa: true } },
        select: { id: true },
      });
      if (!membresia) throw new ForbiddenException('No eres miembro de esa empresa');
      await tx.usuario.update({ where: { id: usuarioId }, data: { empresaActivaId: empresaId } });
    });
  }
}

/** El Administrador siempre tiene todos los permisos (docs/decisiones/0002). */
export function permisosDelRol(codigoRol: string, guardados: readonly string[]): Permiso[] {
  if (codigoRol === CODIGO_ROL_ADMINISTRADOR) return [...PERMISOS];
  // Un permiso solo del Administrador no cuenta en otro rol, aunque estuviera guardado.
  return PERMISOS.filter(
    (permiso) => guardados.includes(permiso) && !PERMISOS_SOLO_ADMINISTRADOR.includes(permiso),
  );
}
