import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Invitacion, RespuestaInvitacion } from '@lotiva/shared';
import { ProveedorAuth } from '../auth/proveedor-auth.js';
import type { SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type ContextoSesion } from '../base-datos/base-datos.service.js';
import { Prisma } from '../generated/prisma/client.js';

const YA_ES_MIEMBRO = 'Esa persona ya es miembro de esta empresa';

@Injectable()
export class InvitacionesService {
  constructor(
    @Inject(BaseDatosService) private readonly bd: BaseDatosService,
    @Inject(ProveedorAuth) private readonly auth: ProveedorAuth,
  ) {}

  /**
   * Agrega a una persona a la empresa activa con un rol.
   * - Si no tiene cuenta, Supabase le envía un correo para crear su contraseña.
   * - Si ya tiene cuenta (por estar en otra empresa), solo se la agrega aquí.
   * El cambio queda en la auditoría.
   */
  async invitar(sesion: SesionValidada, datos: Invitacion): Promise<RespuestaInvitacion> {
    if (!sesion.empresaActiva) throw new Error('Invitar requiere una empresa activa');
    const contexto: ContextoSesion = {
      empresaId: sesion.empresaActiva.id,
      usuarioId: sesion.usuario.id,
    };

    const existente = await this.bd.enEmpresa(contexto, async (tx) => {
      await this.buscarRol(tx, contexto.empresaId, datos.rolCodigo);
      const [fila] = await tx.$queryRaw<{ id: string | null }[]>`
        SELECT lotiva.usuario_por_correo(${datos.correo}) AS id`;
      const id = fila?.id ?? null;
      if (id) {
        const membresia = await tx.membresia.findUnique({
          where: { empresaId_usuarioId: { empresaId: contexto.empresaId, usuarioId: id } },
          select: { activa: true },
        });
        if (membresia?.activa === false) {
          throw new ConflictException(
            'Esa persona está desactivada en esta empresa. Reactívala desde Usuarios',
          );
        }
        if (membresia) throw new ConflictException(YA_ES_MIEMBRO);
      }
      return id;
    });

    let usuarioId = existente;
    if (!usuarioId) {
      const resultado = await this.auth.invitar(datos.correo, datos.nombre);
      if (resultado === 'correo_ya_registrado') {
        throw new ConflictException(
          'Ese correo ya tiene una cuenta de acceso, pero no está registrado en el sistema',
        );
      }
      usuarioId = resultado.usuarioId;
    }

    try {
      await this.registrar(contexto, datos, usuarioId, existente === null);
    } catch (error) {
      // Si la cuenta se acaba de crear y el registro falló, se deshace la cuenta.
      if (existente === null) await this.auth.eliminar(usuarioId);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Esa persona ya está registrada. Vuelve a intentarlo');
      }
      throw error;
    }
    return { usuarioId, cuentaNueva: existente === null };
  }

  private async registrar(
    contexto: ContextoSesion,
    datos: Invitacion,
    usuarioId: string,
    cuentaNueva: boolean,
  ): Promise<void> {
    await this.bd.enEmpresa(contexto, async (tx) => {
      const rol = await this.buscarRol(tx, contexto.empresaId, datos.rolCodigo);
      if (cuentaNueva) {
        // createMany no pide leer la fila creada: RLS aún no deja verla, porque
        // la persona todavía no es miembro de la empresa.
        await tx.usuario.createMany({
          data: [
            {
              id: usuarioId,
              correo: datos.correo,
              nombre: datos.nombre,
              empresaActivaId: contexto.empresaId,
            },
          ],
        });
      }
      const membresia = await tx.membresia.create({
        data: { empresaId: contexto.empresaId, usuarioId, rolId: rol.id },
        select: { id: true },
      });
      await tx.auditoria.create({
        data: {
          empresaId: contexto.empresaId,
          usuarioId: contexto.usuarioId,
          entidad: 'membresia',
          entidadId: membresia.id,
          accion: 'invitar',
          valorNuevo: { usuarioId, correo: datos.correo, rol: rol.codigo, activa: true },
        },
        select: { id: true },
      });
    });
  }

  private async buscarRol(
    tx: Prisma.TransactionClient,
    empresaId: string,
    codigo: string,
  ): Promise<{ id: string; codigo: string }> {
    const rol = await tx.rol.findUnique({
      where: { empresaId_codigo: { empresaId, codigo } },
      select: { id: true, codigo: true },
    });
    if (!rol) throw new NotFoundException('Ese rol no existe en esta empresa');
    return rol;
  }
}
