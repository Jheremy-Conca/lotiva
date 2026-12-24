import { Module } from '@nestjs/common';
import { DespachosController } from './despachos.controller.js';
import { DespachosService } from './despachos.service.js';
import { PedidosController } from './pedidos.controller.js';
import { PedidosService } from './pedidos.service.js';

@Module({
  controllers: [PedidosController, DespachosController],
  providers: [PedidosService, DespachosService],
})
export class PedidosModule {}
