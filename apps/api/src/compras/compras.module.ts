import { Module } from '@nestjs/common';
import { OrdenesCompraController } from './ordenes-compra.controller.js';
import { OrdenesCompraService } from './ordenes-compra.service.js';
import { RecepcionesController } from './recepciones.controller.js';
import { RecepcionesService } from './recepciones.service.js';
import { ProveedoresController } from './proveedores.controller.js';
import { ProveedoresService } from './proveedores.service.js';

@Module({
  controllers: [ProveedoresController, OrdenesCompraController, RecepcionesController],
  providers: [ProveedoresService, OrdenesCompraService, RecepcionesService],
})
export class ComprasModule {}
