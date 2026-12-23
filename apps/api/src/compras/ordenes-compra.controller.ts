import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  anulacionOrdenCompraSchema,
  datosOrdenCompraSchema,
  emisionOrdenCompraSchema,
  filtroOrdenesCompraSchema,
  type OrdenCompra,
  type RespuestaOrdenesCompra,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { OrdenesCompraService } from './ordenes-compra.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('ordenes-compra')
export class OrdenesCompraController {
  constructor(@Inject(OrdenesCompraService) private readonly ordenes: OrdenesCompraService) {}

  @Get()
  @RequierePermiso('ordenes_compra.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaOrdenesCompra> {
    return this.ordenes.listar(sesion, validar(filtroOrdenesCompraSchema, consulta));
  }

  /** Va antes de ":id" para que no se confunda con un id. */
  @Get('configuracion')
  @RequierePermiso('ordenes_compra.editar')
  async configuracion(@Sesion() sesion: SesionValidada): Promise<{ tasaIgv: string }> {
    return this.ordenes.configuracion(sesion);
  }

  @Get(':id')
  @RequierePermiso('ordenes_compra.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<OrdenCompra> {
    return this.ordenes.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('ordenes_compra.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<OrdenCompra> {
    return this.ordenes.crear(sesion, validar(datosOrdenCompraSchema, cuerpo));
  }

  @Put(':id')
  @RequierePermiso('ordenes_compra.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<OrdenCompra> {
    return this.ordenes.editar(
      sesion,
      validar(idSchema, id),
      validar(datosOrdenCompraSchema, cuerpo),
    );
  }

  @Post(':id/emitir')
  @HttpCode(200)
  @RequierePermiso('ordenes_compra.editar')
  async emitir(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<OrdenCompra> {
    const idValido = validar(idSchema, id);
    const { actualizadoEn } = validar(emisionOrdenCompraSchema, cuerpo);
    return this.ordenes.emitir(sesion, idValido, actualizadoEn);
  }

  @Post(':id/anular')
  @HttpCode(200)
  @RequierePermiso('ordenes_compra.anular')
  async anular(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<OrdenCompra> {
    const idValido = validar(idSchema, id);
    return this.ordenes.anular(
      sesion,
      idValido,
      validar(anulacionOrdenCompraSchema, cuerpo).motivo,
    );
  }
}
