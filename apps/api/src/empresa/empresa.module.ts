import { Module } from '@nestjs/common';
import { AlmacenArchivos, AlmacenSupabase } from '../archivos/almacen-archivos.js';
import { leerConfiguracion } from '../configuracion.js';
import { EmpresaController } from './empresa.controller.js';
import { EmpresaService } from './empresa.service.js';

/** Espacio privado de Supabase Storage para los logos (ver supabase/config.jsonc). */
export const ESPACIO_LOGOS = 'logos';

@Module({
  controllers: [EmpresaController],
  providers: [
    EmpresaService,
    {
      provide: AlmacenArchivos,
      useFactory: () => {
        const { SUPABASE_URL, SUPABASE_SECRET_KEY } = leerConfiguracion(process.env);
        return new AlmacenSupabase(SUPABASE_URL, SUPABASE_SECRET_KEY, ESPACIO_LOGOS);
      },
    },
  ],
  // El PDF de las proformas usa el logo.
  exports: [AlmacenArchivos],
})
export class EmpresaModule {}
