import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { BaseDatosModule } from './base-datos/base-datos.module.js';
import { InvitacionesModule } from './invitaciones/invitaciones.module.js';
import { SaludModule } from './salud/salud.module.js';

@Module({ imports: [BaseDatosModule, AuthModule, InvitacionesModule, SaludModule] })
export class AppModule {}
