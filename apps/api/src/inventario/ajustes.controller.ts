import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  consultaLotesDisponiblesSchema,
  datosAjusteSchema,
  filtroAjustesSchema,
  type Ajuste,
  type RespuestaAjustes,
  type RespuestaLotesDisponibles,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { AjustesService } from './ajustes.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('ajustes')
export class AjustesController {
  constructor(@Inject(AjustesService) private readonly ajustes: AjustesService) {}

  @Get()
  @RequierePermiso('inventario.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaAjustes> {
    return this.ajustes.listar(sesion, validar(filtroAjustesSchema, consulta));
  }

  /** Va antes de ":id" para que no se confunda con un id. Sirve para elegir de qué lotes sacar. */
  @Get('lotes')
  @RequierePermiso('inventario.mover')
  async lotesDisponibles(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaLotesDisponibles> {
    return this.ajustes.lotesDisponibles(sesion, validar(consultaLotesDisponiblesSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('inventario.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Ajuste> {
    return this.ajustes.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('inventario.mover')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Ajuste> {
    return this.ajustes.crear(sesion, validar(datosAjusteSchema, cuerpo));
  }
}
