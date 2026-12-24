import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  filtroLotesSchema,
  filtroStockSchema,
  type RespuestaLotes,
  type RespuestaStock,
} from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ExistenciasService } from './existencias.service.js';

/** Consultas de stock. Todos los roles las ven; los costos, solo quien tiene permiso. */
@Controller('inventario')
export class ExistenciasController {
  constructor(@Inject(ExistenciasService) private readonly existencias: ExistenciasService) {}

  @Get('stock')
  @RequierePermiso('inventario.ver')
  async stock(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaStock> {
    return this.existencias.stock(sesion, validar(filtroStockSchema, consulta));
  }

  @Get('lotes')
  @RequierePermiso('inventario.ver')
  async lotes(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaLotes> {
    return this.existencias.lotes(sesion, validar(filtroLotesSchema, consulta));
  }
}
