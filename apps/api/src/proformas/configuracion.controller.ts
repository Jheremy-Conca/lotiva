import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import { cambioConfiguracionProformasSchema, type ConfiguracionProformas } from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ConfiguracionProformasService } from './configuracion.service.js';

@Controller('proformas/configuracion')
export class ConfiguracionProformasController {
  constructor(
    @Inject(ConfiguracionProformasService)
    private readonly configuracion: ConfiguracionProformasService,
  ) {}

  @Get()
  @RequierePermiso('empresa.ver')
  async ver(@Sesion() sesion: SesionValidada): Promise<ConfiguracionProformas> {
    return this.configuracion.ver(sesion);
  }

  @Put()
  @RequierePermiso('empresa.editar')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Body() cuerpo: unknown,
  ): Promise<ConfiguracionProformas> {
    return this.configuracion.editar(sesion, validar(cambioConfiguracionProformasSchema, cuerpo));
  }
}
