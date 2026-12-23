import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put, Query } from '@nestjs/common';
import {
  cambioActivaCategoriaSchema,
  cambioActivoProductoSchema,
  cambioPrecioListaSchema,
  datosCategoriaSchema,
  datosProductoSchema,
  filtroProductosSchema,
  type Categoria,
  type Producto,
  type RespuestaProductos,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { CategoriasService } from './categorias.service.js';
import { ProductosService } from './productos.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('productos')
export class ProductosController {
  constructor(@Inject(ProductosService) private readonly productos: ProductosService) {}

  @Get()
  @RequierePermiso('productos.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaProductos> {
    return this.productos.listar(sesion, validar(filtroProductosSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('productos.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Producto> {
    return this.productos.obtener(sesion, validar(idSchema, id));
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('productos.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Producto> {
    return this.productos.crear(sesion, validar(datosProductoSchema, cuerpo));
  }

  @Put(':id')
  @RequierePermiso('productos.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Producto> {
    return this.productos.editar(
      sesion,
      validar(idSchema, id),
      validar(datosProductoSchema, cuerpo),
    );
  }

  @Put(':id/precio-lista')
  @RequierePermiso('productos.editar')
  async cambiarPrecioLista(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Producto> {
    return this.productos.cambiarPrecioLista(
      sesion,
      validar(idSchema, id),
      validar(cambioPrecioListaSchema, cuerpo),
    );
  }

  @Put(':id/activo')
  @RequierePermiso('productos.editar')
  async cambiarActivo(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Producto> {
    const { activo } = validar(cambioActivoProductoSchema, cuerpo);
    return this.productos.cambiarActivo(sesion, validar(idSchema, id), activo);
  }
}

@Controller('categorias')
export class CategoriasController {
  constructor(@Inject(CategoriasService) private readonly categorias: CategoriasService) {}

  @Get()
  @RequierePermiso('productos.ver')
  async listar(@Sesion() sesion: SesionValidada): Promise<Categoria[]> {
    return this.categorias.listar(sesion);
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('productos.editar')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Categoria> {
    return this.categorias.crear(sesion, validar(datosCategoriaSchema, cuerpo).nombre);
  }

  @Put(':id')
  @RequierePermiso('productos.editar')
  async renombrar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Categoria> {
    const { nombre } = validar(datosCategoriaSchema, cuerpo);
    return this.categorias.renombrar(sesion, validar(idSchema, id), nombre);
  }

  @Put(':id/activa')
  @RequierePermiso('productos.editar')
  async cambiarActiva(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Categoria> {
    const { activa } = validar(cambioActivaCategoriaSchema, cuerpo);
    return this.categorias.cambiarActiva(sesion, validar(idSchema, id), activa);
  }
}
