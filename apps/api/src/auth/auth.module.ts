import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { leerConfiguracion } from '../configuracion.js';
import { ProveedorAuth, ProveedorAuthSupabase } from './proveedor-auth.js';
import { SesionController } from './sesion.controller.js';
import { SesionGuard } from './sesion.guard.js';
import { SesionService } from './sesion.service.js';
import { VerificadorToken } from './verificador-token.js';

@Module({
  controllers: [SesionController],
  providers: [
    SesionService,
    { provide: APP_GUARD, useClass: SesionGuard },
    {
      provide: VerificadorToken,
      useFactory: () => VerificadorToken.desdeSupabase(leerConfiguracion(process.env).SUPABASE_URL),
    },
    {
      provide: ProveedorAuth,
      useFactory: () => {
        const { SUPABASE_URL, SUPABASE_SECRET_KEY } = leerConfiguracion(process.env);
        return new ProveedorAuthSupabase(SUPABASE_URL, SUPABASE_SECRET_KEY);
      },
    },
  ],
  exports: [ProveedorAuth],
})
export class AuthModule {}
