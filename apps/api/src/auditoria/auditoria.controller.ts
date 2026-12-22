import { Controller, Get, Inject, Query } from '@nestjs/common';
import { filtroAuditoriaSchema, type RespuestaAuditoria } from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { AuditoriaService } from './auditoria.service.js';

@Controller('auditoria')
export class AuditoriaController {
  constructor(@Inject(AuditoriaService) private readonly auditoria: AuditoriaService) {}

  @Get()
  @RequierePermiso('auditoria.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaAuditoria> {
    return this.auditoria.listar(sesion, validar(filtroAuditoriaSchema, consulta));
  }
}
