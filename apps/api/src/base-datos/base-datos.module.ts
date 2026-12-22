import { Global, Module } from '@nestjs/common';
import { leerConfiguracion } from '../configuracion.js';
import { BaseDatosService } from './base-datos.service.js';

@Global()
@Module({
  providers: [
    {
      provide: BaseDatosService,
      useFactory: () => new BaseDatosService(leerConfiguracion(process.env).DATABASE_URL_API),
    },
  ],
  exports: [BaseDatosService],
})
export class BaseDatosModule {}
