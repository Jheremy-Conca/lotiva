import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import {
  anulacionDespachoSchema,
  correccionDespachoSchema,
  datosDespachoSchema,
  type Despacho,
  type PreparacionDespacho,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { DespachosService } from './despachos.service.js';

const idSchema = z.uuid('Id no válido');

/**
 * Despacho en dos pasos: preparar (POST /despachos), corregir o anular mientras está
 * preparado, y despachar (sale del stock).
 */
@Controller()
export class DespachosController {
  constructor(@Inject(DespachosService) private readonly despachos: DespachosService) {}

  /** Lo que falta preparar del pedido, con la propuesta de lotes. */
  @Get('pedidos/:id/despacho')
  @RequierePermiso('pedidos.despachar')
  async preparacion(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
  ): Promise<PreparacionDespacho> {
    return this.despachos.preparacion(sesion, validar(idSchema, id));
  }

  /** Para corregir un despacho preparado: sus líneas y los lotes del almacén. */
  @Get('despachos/:id/preparacion')
  @RequierePermiso('pedidos.despachar')
  async preparacionDeDespacho(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
  ): Promise<PreparacionDespacho> {
    return this.despachos.preparacion(sesion, null, validar(idSchema, id));
  }

  @Post('despachos')
  @HttpCode(201)
  @RequierePermiso('pedidos.despachar')
  async preparar(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Despacho> {
    return this.despachos.preparar(sesion, validar(datosDespachoSchema, cuerpo));
  }

  @Get('despachos/:id')
  @RequierePermiso('pedidos.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Despacho> {
    return this.despachos.obtener(sesion, validar(idSchema, id));
  }

  @Put('despachos/:id')
  @RequierePermiso('pedidos.despachar')
  async corregir(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Despacho> {
    return this.despachos.corregir(
      sesion,
      validar(idSchema, id),
      validar(correccionDespachoSchema, cuerpo),
    );
  }

  @Post('despachos/:id/anular')
  @HttpCode(200)
  @RequierePermiso('pedidos.despachar')
  async anular(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Despacho> {
    const { motivo } = validar(anulacionDespachoSchema, cuerpo);
    return this.despachos.anular(sesion, validar(idSchema, id), motivo);
  }

  /** Sale del stock lo preparado y queda en el kardex. */
  @Post('despachos/:id/despachar')
  @HttpCode(200)
  @RequierePermiso('pedidos.despachar')
  async despachar(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Despacho> {
    return this.despachos.despachar(sesion, validar(idSchema, id));
  }
}
