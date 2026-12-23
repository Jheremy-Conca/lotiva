import { Module } from '@nestjs/common';
import { CategoriasService } from './categorias.service.js';
import { CategoriasController, ProductosController } from './productos.controller.js';
import { ProductosService } from './productos.service.js';

@Module({
  controllers: [ProductosController, CategoriasController],
  providers: [ProductosService, CategoriasService],
})
export class ProductosModule {}
