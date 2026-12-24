import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { datosDespachoSchema, type Despacho, type PreparacionDespacho } from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { DespachosService } from './despachos.service.js';

const idSchema = z.uuid('Id no válido');

@Controller()
export class DespachosController {
  constructor(@Inject(DespachosService) private readonly despachos: DespachosService) {}

  /** Lo que falta despachar del pedido, con la propuesta de lotes. */
  @Get('pedidos/:id/despacho')
  @RequierePermiso('pedidos.despachar')
  async preparar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
  ): Promise<PreparacionDespacho> {
    return this.despachos.preparar(sesion, validar(idSchema, id));
  }

  @Post('despachos')
  @HttpCode(201)
  @RequierePermiso('pedidos.despachar')
  async registrar(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Despacho> {
    return this.despachos.registrar(sesion, validar(datosDespachoSchema, cuerpo));
  }

  @Get('despachos/:id')
  @RequierePermiso('pedidos.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Despacho> {
    return this.despachos.obtener(sesion, validar(idSchema, id));
  }
}
