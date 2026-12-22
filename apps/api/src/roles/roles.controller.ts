import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import { cambioPermisosSchema, type RolConPermisos } from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { RolesService } from './roles.service.js';

@Controller('roles')
export class RolesController {
  constructor(@Inject(RolesService) private readonly roles: RolesService) {}

  @Get()
  @RequierePermiso('roles.ver')
  async listar(@Sesion() sesion: SesionValidada): Promise<RolConPermisos[]> {
    return this.roles.listar(sesion);
  }

  @Put(':rolId/permisos')
  @RequierePermiso('roles.editar')
  async cambiarPermisos(
    @Sesion() sesion: SesionValidada,
    @Param('rolId') rolId: string,
    @Body() cuerpo: unknown,
  ): Promise<RolConPermisos> {
    const { permisos } = validar(cambioPermisosSchema, cuerpo);
    return this.roles.cambiarPermisos(sesion, validar(z.uuid('Id no válido'), rolId), permisos);
  }
}
