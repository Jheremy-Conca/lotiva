import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { cambioActivoAlmacenSchema, datosAlmacenSchema, type Almacen } from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { AlmacenesService } from './almacenes.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('almacenes')
export class AlmacenesController {
  constructor(@Inject(AlmacenesService) private readonly almacenes: AlmacenesService) {}

  /** Los ve todo miembro de la empresa: se eligen en compras y movimientos de stock. */
  @Get()
  @RequierePermiso('empresa.ver')
  async listar(@Sesion() sesion: SesionValidada): Promise<Almacen[]> {
    return this.almacenes.listar(sesion);
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('almacenes.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Almacen> {
    return this.almacenes.crear(sesion, validar(datosAlmacenSchema, cuerpo));
  }

  @Put(':id')
  @RequierePermiso('almacenes.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Almacen> {
    return this.almacenes.editar(
      sesion,
      validar(idSchema, id),
      validar(datosAlmacenSchema, cuerpo),
    );
  }

  @Put(':id/activo')
  @RequierePermiso('almacenes.editar')
  async cambiarActivo(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Almacen> {
    const { activo } = validar(cambioActivoAlmacenSchema, cuerpo);
    return this.almacenes.cambiarActivo(sesion, validar(idSchema, id), activo);
  }
}
