import { Controller, Get } from '@nestjs/common';
import { NOMBRE_SISTEMA, type RespuestaSalud } from '@lotiva/shared';
import { Publica } from '../auth/sesion.js';

/** Permite comprobar que la API está en línea (lo usarán el alojamiento y las pruebas). */
@Controller('salud')
@Publica()
export class SaludController {
  @Get()
  obtener(): RespuestaSalud {
    return { estado: 'ok', sistema: NOMBRE_SISTEMA };
  }
}
