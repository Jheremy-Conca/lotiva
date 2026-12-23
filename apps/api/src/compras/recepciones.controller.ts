import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  anulacionRecepcionSchema,
  datosRecepcionSchema,
  filtroOrdenesPorRecibirSchema,
  filtroRecepcionesSchema,
  type OrdenPorRecibir,
  type Recepcion,
  type RespuestaOrdenesPorRecibir,
  type RespuestaRecepciones,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { RecepcionesService } from './recepciones.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('recepciones')
export class RecepcionesController {
  constructor(@Inject(RecepcionesService) private readonly recepciones: RecepcionesService) {}

  @Get()
  @RequierePermiso('inventario.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaRecepciones> {
    return this.recepciones.listar(sesion, validar(filtroRecepcionesSchema, consulta));
  }

  /** Van antes de ":id" para que no se confundan con un id. */
  @Get('ordenes')
  @RequierePermiso('inventario.mover')
  async ordenesPorRecibir(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaOrdenesPorRecibir> {
    return this.recepciones.ordenesPorRecibir(
      sesion,
      validar(filtroOrdenesPorRecibirSchema, consulta),
    );
  }

  @Get('ordenes/:id')
  @RequierePermiso('inventario.mover')
  async ordenPorRecibir(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
  ): Promise<OrdenPorRecibir> {
    return this.recepciones.ordenPorRecibir(sesion, validar(idSchema, id));
  }

  @Get(':id')
  @RequierePermiso('inventario.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Recepcion> {
    return this.recepciones.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('inventario.mover')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Recepcion> {
    return this.recepciones.crear(sesion, validar(datosRecepcionSchema, cuerpo));
  }

  @Post(':id/anular')
  @HttpCode(200)
  @RequierePermiso('inventario.anular')
  async anular(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Recepcion> {
    const idValido = validar(idSchema, id);
    return this.recepciones.anular(
      sesion,
      idValido,
      validar(anulacionRecepcionSchema, cuerpo).motivo,
    );
  }
}
