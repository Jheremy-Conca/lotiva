import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  cambioActivoClienteSchema,
  datosClienteSchema,
  filtroClientesSchema,
  type Cliente,
  type RespuestaClientes,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ClientesService } from './clientes.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('clientes')
export class ClientesController {
  constructor(@Inject(ClientesService) private readonly clientes: ClientesService) {}

  @Get()
  @RequierePermiso('clientes.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaClientes> {
    return this.clientes.listar(sesion, validar(filtroClientesSchema, consulta));
  }

  @Get('vendedores')
  @RequierePermiso('clientes.ver')
  async vendedores(@Sesion() sesion: SesionValidada): Promise<{ id: string; nombre: string }[]> {
    return this.clientes.vendedores(sesion);
  }

  @Get(':id')
  @RequierePermiso('clientes.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Cliente> {
    return this.clientes.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('clientes.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Cliente> {
    return this.clientes.crear(sesion, validar(datosClienteSchema, cuerpo));
  }

  @Put(':id')
  @RequierePermiso('clientes.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Cliente> {
    return this.clientes.editar(sesion, validar(idSchema, id), validar(datosClienteSchema, cuerpo));
  }

  @Put(':id/activo')
  @RequierePermiso('clientes.editar')
  async cambiarActivo(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Cliente> {
    const { activo } = validar(cambioActivoClienteSchema, cuerpo);
    return this.clientes.cambiarActivo(sesion, validar(idSchema, id), activo);
  }
}
