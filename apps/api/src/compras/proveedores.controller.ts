import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  cambioActivoProveedorSchema,
  datosProveedorSchema,
  filtroProveedoresSchema,
  type Proveedor,
  type RespuestaProveedores,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ProveedoresService } from './proveedores.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('proveedores')
export class ProveedoresController {
  constructor(@Inject(ProveedoresService) private readonly proveedores: ProveedoresService) {}

  @Get()
  @RequierePermiso('proveedores.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaProveedores> {
    return this.proveedores.listar(sesion, validar(filtroProveedoresSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('proveedores.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Proveedor> {
    return this.proveedores.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('proveedores.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Proveedor> {
    return this.proveedores.crear(sesion, validar(datosProveedorSchema, cuerpo));
  }

  @Put(':id')
  @RequierePermiso('proveedores.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proveedor> {
    return this.proveedores.editar(
      sesion,
      validar(idSchema, id),
      validar(datosProveedorSchema, cuerpo),
    );
  }

  @Put(':id/activo')
  @RequierePermiso('proveedores.editar')
  async cambiarActivo(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proveedor> {
    const { activo } = validar(cambioActivoProveedorSchema, cuerpo);
    return this.proveedores.cambiarActivo(sesion, validar(idSchema, id), activo);
  }
}
