import { Module } from '@nestjs/common';
import { EmpresaModule } from '../empresa/empresa.module.js';
import { ConfiguracionProformasController } from './configuracion.controller.js';
import { ConfiguracionProformasService } from './configuracion.service.js';
import { ProformasController } from './proformas.controller.js';
import { ProformasService } from './proformas.service.js';

@Module({
  imports: [EmpresaModule],
  // La configuración va primero: "/proformas/configuracion" no debe tomarse como un id.
  controllers: [ConfiguracionProformasController, ProformasController],
  providers: [ConfiguracionProformasService, ProformasService],
})
export class ProformasModule {}
