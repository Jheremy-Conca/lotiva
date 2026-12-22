import { Body, Controller, Get, Inject, Param, Put, Query } from '@nestjs/common';
import {
  cambioActivoSchema,
  cambioRolSchema,
  filtroUsuariosSchema,
  type Miembro,
  type RespuestaUsuarios,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { UsuariosService } from './usuarios.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('usuarios')
export class UsuariosController {
  constructor(@Inject(UsuariosService) private readonly usuarios: UsuariosService) {}

  @Get()
  @RequierePermiso('usuarios.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaUsuarios> {
    return this.usuarios.listar(sesion, validar(filtroUsuariosSchema, consulta));
  }

  @Put(':usuarioId/rol')
  @RequierePermiso('usuarios.editar')
  async cambiarRol(
    @Sesion() sesion: SesionValidada,
    @Param('usuarioId') usuarioId: string,
    @Body() cuerpo: unknown,
  ): Promise<Miembro> {
    const { rolCodigo } = validar(cambioRolSchema, cuerpo);
    return this.usuarios.cambiarRol(sesion, validar(idSchema, usuarioId), rolCodigo);
  }

  @Put(':usuarioId/activo')
  @RequierePermiso('usuarios.editar')
  async cambiarActivo(
    @Sesion() sesion: SesionValidada,
    @Param('usuarioId') usuarioId: string,
    @Body() cuerpo: unknown,
  ): Promise<Miembro> {
    const { activa } = validar(cambioActivoSchema, cuerpo);
    return this.usuarios.cambiarActivo(sesion, validar(idSchema, usuarioId), activa);
  }
}
