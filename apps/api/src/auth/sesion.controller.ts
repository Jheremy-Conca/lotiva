import { Body, Controller, Get, HttpCode, Inject, Put } from '@nestjs/common';
import { empresaActivaSchema, type RespuestaSesion } from '@lotiva/shared';
import { validar } from '../comun/validar.js';
import { Sesion, type SesionValidada } from './sesion.js';
import { SesionService } from './sesion.service.js';

@Controller('sesion')
export class SesionController {
  constructor(@Inject(SesionService) private readonly sesiones: SesionService) {}

  /** Quién soy, en qué empresas estoy, cuál está activa y qué puedo hacer en ella. */
  @Get()
  obtener(@Sesion() sesion: SesionValidada): RespuestaSesion {
    return sesion;
  }

  @Put('empresa-activa')
  @HttpCode(200)
  async cambiarEmpresa(
    @Sesion() sesion: SesionValidada,
    @Body() cuerpo: unknown,
  ): Promise<RespuestaSesion> {
    const { empresaId } = validar(empresaActivaSchema, cuerpo);
    await this.sesiones.cambiarEmpresaActiva(sesion.usuario.id, empresaId);
    const nueva = await this.sesiones.cargar(sesion.usuario.id);
    if (!nueva) throw new Error('La sesión desapareció al cambiar de empresa');
    return nueva;
  }
}
