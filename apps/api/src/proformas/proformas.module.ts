import { Module } from '@nestjs/common';
import { ConfiguracionProformasController } from './configuracion.controller.js';
import { ConfiguracionProformasService } from './configuracion.service.js';

@Module({
  controllers: [ConfiguracionProformasController],
  providers: [ConfiguracionProformasService],
})
export class ProformasModule {}
