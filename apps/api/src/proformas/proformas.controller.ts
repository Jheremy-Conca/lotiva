import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  consultaPrecioSugeridoSchema,
  datosProformaSchema,
  filtroProformasSchema,
  type PrecioSugerido,
  type Proforma,
  type RespuestaProformas,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ProformasService } from './proformas.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('proformas')
export class ProformasController {
  constructor(@Inject(ProformasService) private readonly proformas: ProformasService) {}

  @Get()
  @RequierePermiso('proformas.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaProformas> {
    return this.proformas.listar(sesion, validar(filtroProformasSchema, consulta));
  }

  /** Va antes de ":id" para que no se confunda con un id. */
  @Get('precio-sugerido')
  @RequierePermiso('proformas.crear')
  async precioSugerido(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<PrecioSugerido> {
    return this.proformas.precioSugerido(sesion, validar(consultaPrecioSugeridoSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('proformas.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Proforma> {
    return this.proformas.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('proformas.crear')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Proforma> {
    return this.proformas.crear(sesion, validar(datosProformaSchema, cuerpo));
  }

  /** Las propias con "proformas.crear"; las de otros, además, con "proformas.editar". */
  @Put(':id')
  @RequierePermiso('proformas.crear')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    return this.proformas.editar(
      sesion,
      validar(idSchema, id),
      validar(datosProformaSchema, cuerpo),
    );
  }
}
