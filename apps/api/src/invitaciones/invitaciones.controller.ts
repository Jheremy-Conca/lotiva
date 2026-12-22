import { Body, Controller, Inject, Post } from '@nestjs/common';
import { invitacionSchema, type RespuestaInvitacion } from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { InvitacionesService } from './invitaciones.service.js';

@Controller('invitaciones')
export class InvitacionesController {
  constructor(@Inject(InvitacionesService) private readonly invitaciones: InvitacionesService) {}

  @Post()
  @RequierePermiso('usuarios.invitar')
  async invitar(
    @Sesion() sesion: SesionValidada,
    @Body() cuerpo: unknown,
  ): Promise<RespuestaInvitacion> {
    return this.invitaciones.invitar(sesion, validar(invitacionSchema, cuerpo));
  }
}
