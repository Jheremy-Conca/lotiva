import { Module } from '@nestjs/common';
import { ConfiguracionProformasController } from './configuracion.controller.js';
import { ConfiguracionProformasService } from './configuracion.service.js';
import { ProformasController } from './proformas.controller.js';
import { ProformasService } from './proformas.service.js';

@Module({
  // La configuración va primero: "/proformas/configuracion" no debe tomarse como un id.
  controllers: [ConfiguracionProformasController, ProformasController],
  providers: [ConfiguracionProformasService, ProformasService],
})
export class ProformasModule {}
