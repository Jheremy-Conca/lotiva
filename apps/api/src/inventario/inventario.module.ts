import { Module } from '@nestjs/common';
import { AjustesController } from './ajustes.controller.js';
import { AjustesService } from './ajustes.service.js';
import { AlmacenesController } from './almacenes.controller.js';
import { AlmacenesService } from './almacenes.service.js';
import { ExistenciasController } from './existencias.controller.js';
import { ExistenciasService } from './existencias.service.js';
import { KardexService } from './kardex.service.js';
import { FraccionamientosController } from './fraccionamientos.controller.js';
import { FraccionamientosService } from './fraccionamientos.service.js';
import { TransferenciasController } from './transferencias.controller.js';
import { TransferenciasService } from './transferencias.service.js';

@Module({
  controllers: [
    AlmacenesController,
    AjustesController,
    TransferenciasController,
    FraccionamientosController,
    ExistenciasController,
  ],
  providers: [
    AlmacenesService,
    AjustesService,
    TransferenciasService,
    FraccionamientosService,
    ExistenciasService,
    KardexService,
  ],
})
export class InventarioModule {}
