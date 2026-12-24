import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import {
  datosTransferenciaSchema,
  filtroTransferenciasSchema,
  type RespuestaTransferencias,
  type Transferencia,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { TransferenciasService } from './transferencias.service.js';

const idSchema = z.uuid('Id no válido');

/** Los lotes con stock de un almacén se piden en /ajustes/lotes. */
@Controller('transferencias')
export class TransferenciasController {
  constructor(
    @Inject(TransferenciasService) private readonly transferencias: TransferenciasService,
  ) {}

  @Get()
  @RequierePermiso('inventario.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaTransferencias> {
    return this.transferencias.listar(sesion, validar(filtroTransferenciasSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('inventario.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Transferencia> {
    return this.transferencias.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('inventario.mover')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Transferencia> {
    return this.transferencias.crear(sesion, validar(datosTransferenciaSchema, cuerpo));
  }
}
