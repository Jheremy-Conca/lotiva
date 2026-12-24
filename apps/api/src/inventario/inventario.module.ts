import { Module } from '@nestjs/common';
import { AjustesController } from './ajustes.controller.js';
import { AjustesService } from './ajustes.service.js';
import { AlmacenesController } from './almacenes.controller.js';
import { AlmacenesService } from './almacenes.service.js';
import { TransferenciasController } from './transferencias.controller.js';
import { TransferenciasService } from './transferencias.service.js';

@Module({
  controllers: [AlmacenesController, AjustesController, TransferenciasController],
  providers: [AlmacenesService, AjustesService, TransferenciasService],
})
export class InventarioModule {}
