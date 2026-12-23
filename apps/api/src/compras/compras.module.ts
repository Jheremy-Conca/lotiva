import { Module } from '@nestjs/common';
import { OrdenesCompraController } from './ordenes-compra.controller.js';
import { OrdenesCompraService } from './ordenes-compra.service.js';
import { ProveedoresController } from './proveedores.controller.js';
import { ProveedoresService } from './proveedores.service.js';

@Module({
  controllers: [ProveedoresController, OrdenesCompraController],
  providers: [ProveedoresService, OrdenesCompraService],
})
export class ComprasModule {}
