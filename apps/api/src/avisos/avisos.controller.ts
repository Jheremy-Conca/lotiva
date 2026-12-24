import { Body, Controller, Get, HttpCode, Inject, Post, Query } from '@nestjs/common';
import { atencionAvisoSchema, filtroAvisosSchema, type RespuestaAvisos } from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { AvisosService } from './avisos.service.js';

/**
 * Cada persona ve solo sus avisos. Qué tipos le salen depende de sus permisos (ver el
 * servicio); "empresa.ver" lo tienen todos los roles y asegura que haya una empresa activa.
 */
@Controller('avisos')
export class AvisosController {
  constructor(@Inject(AvisosService) private readonly avisos: AvisosService) {}

  @Get()
  @RequierePermiso('empresa.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaAvisos> {
    return this.avisos.listar(sesion, validar(filtroAvisosSchema, consulta));
  }

  @Post('atendido')
  @HttpCode(204)
  @RequierePermiso('empresa.ver')
  async atender(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<void> {
    await this.avisos.atender(sesion, validar(atencionAvisoSchema, cuerpo));
  }
}
