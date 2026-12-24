import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  datosSolicitudSchema,
  filtroSolicitudesSchema,
  ganarSolicitudSchema,
  perderSolicitudSchema,
  proformaSolicitudSchema,
  seguimientoSolicitudSchema,
  type RespuestaSolicitudes,
  type Solicitud,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { SolicitudesService } from './solicitudes.service.js';

const idSchema = z.uuid('Id no válido');

/** Todas piden "solicitudes.usar"; con "solicitudes.ver_todas" se trabajan las de todos. */
@Controller('solicitudes')
export class SolicitudesController {
  constructor(@Inject(SolicitudesService) private readonly solicitudes: SolicitudesService) {}

  @Get()
  @RequierePermiso('solicitudes.usar')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaSolicitudes> {
    return this.solicitudes.listar(sesion, validar(filtroSolicitudesSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('solicitudes.usar')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Solicitud> {
    return this.solicitudes.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('solicitudes.usar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Solicitud> {
    return this.solicitudes.crear(sesion, validar(datosSolicitudSchema, cuerpo));
  }

  @Post(':id/seguimiento')
  @HttpCode(200)
  @RequierePermiso('solicitudes.usar')
  async seguir(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Solicitud> {
    const idValido = validar(idSchema, id);
    return this.solicitudes.seguir(sesion, idValido, validar(seguimientoSolicitudSchema, cuerpo));
  }

  @Post(':id/proforma')
  @HttpCode(200)
  @RequierePermiso('solicitudes.usar')
  async proforma(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Solicitud> {
    const idValido = validar(idSchema, id);
    return this.solicitudes.vincularProforma(
      sesion,
      idValido,
      validar(proformaSolicitudSchema, cuerpo),
    );
  }

  @Post(':id/ganar')
  @HttpCode(200)
  @RequierePermiso('solicitudes.usar')
  async ganar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Solicitud> {
    const idValido = validar(idSchema, id);
    return this.solicitudes.ganar(sesion, idValido, validar(ganarSolicitudSchema, cuerpo).nota);
  }

  @Post(':id/perder')
  @HttpCode(200)
  @RequierePermiso('solicitudes.usar')
  async perder(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Solicitud> {
    const idValido = validar(idSchema, id);
    return this.solicitudes.perder(sesion, idValido, validar(perderSolicitudSchema, cuerpo).motivo);
  }
}
