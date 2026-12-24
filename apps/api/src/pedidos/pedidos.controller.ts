import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  anulacionPedidoSchema,
  datosPedidoSchema,
  filtroPedidosSchema,
  type Pedido,
  type RespuestaPedidos,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { PedidosService } from './pedidos.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('pedidos')
export class PedidosController {
  constructor(@Inject(PedidosService) private readonly pedidos: PedidosService) {}

  @Get()
  @RequierePermiso('pedidos.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaPedidos> {
    return this.pedidos.listar(sesion, validar(filtroPedidosSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('pedidos.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Pedido> {
    return this.pedidos.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('pedidos.crear')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Pedido> {
    return this.pedidos.crear(sesion, validar(datosPedidoSchema, cuerpo));
  }

  @Post(':id/aprobar')
  @HttpCode(200)
  @RequierePermiso('pedidos.aprobar')
  async aprobar(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Pedido> {
    return this.pedidos.aprobar(sesion, validar(idSchema, id));
  }

  @Post(':id/anular')
  @HttpCode(200)
  @RequierePermiso('pedidos.aprobar')
  async anular(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Pedido> {
    const { motivo } = validar(anulacionPedidoSchema, cuerpo);
    return this.pedidos.anular(sesion, validar(idSchema, id), motivo);
  }
}
