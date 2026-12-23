import { Module } from '@nestjs/common';
import { AjustesController } from './ajustes.controller.js';
import { AjustesService } from './ajustes.service.js';
import { AlmacenesController } from './almacenes.controller.js';
import { AlmacenesService } from './almacenes.service.js';

@Module({
  controllers: [AlmacenesController, AjustesController],
  providers: [AlmacenesService, AjustesService],
})
export class InventarioModule {}
