import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  datosFraccionamientoSchema,
  filtroFraccionamientosSchema,
  type Fraccionamiento,
  type RespuestaFraccionamientos,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { FraccionamientosService } from './fraccionamientos.service.js';

const idSchema = z.uuid('Id no válido');

/** Los lotes con stock de un almacén se piden en /ajustes/lotes. */
@Controller('fraccionamientos')
export class FraccionamientosController {
  constructor(
    @Inject(FraccionamientosService) private readonly fraccionamientos: FraccionamientosService,
  ) {}

  @Get()
  @RequierePermiso('inventario.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaFraccionamientos> {
    return this.fraccionamientos.listar(sesion, validar(filtroFraccionamientosSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('inventario.ver')
  async obtener(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
  ): Promise<Fraccionamiento> {
    return this.fraccionamientos.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('inventario.mover')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Fraccionamiento> {
    return this.fraccionamientos.crear(sesion, validar(datosFraccionamientoSchema, cuerpo));
  }
}
