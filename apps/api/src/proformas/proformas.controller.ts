import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  anulacionProformaSchema,
  aprobacionDescuentoSchema,
  consultaPrecioSugeridoSchema,
  datosProformaSchema,
  emisionProformaSchema,
  filtroProformasSchema,
  type PrecioSugerido,
  type Proforma,
  type RespuestaProformas,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ProformasService } from './proformas.service.js';

const idSchema = z.uuid('Id no válido');

@Controller('proformas')
export class ProformasController {
  constructor(@Inject(ProformasService) private readonly proformas: ProformasService) {}

  @Get()
  @RequierePermiso('proformas.ver')
  async listar(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaProformas> {
    return this.proformas.listar(sesion, validar(filtroProformasSchema, consulta));
  }

  /** Va antes de ":id" para que no se confunda con un id. */
  @Get('precio-sugerido')
  @RequierePermiso('proformas.crear')
  async precioSugerido(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<PrecioSugerido> {
    return this.proformas.precioSugerido(sesion, validar(consultaPrecioSugeridoSchema, consulta));
  }

  @Get(':id')
  @RequierePermiso('proformas.ver')
  async obtener(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Proforma> {
    return this.proformas.obtener(sesion, validar(idSchema, id));
  }

  /** PDF para ver o descargar. Sin emitir o anulada, lleva marca de agua. */
  @Get(':id/pdf')
  @RequierePermiso('proformas.ver')
  async pdf(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<StreamableFile> {
    const { nombre, datos } = await this.proformas.pdf(sesion, validar(idSchema, id));
    return new StreamableFile(datos, {
      type: 'application/pdf',
      disposition: `inline; filename="${nombre}"`,
    });
  }

  @Post()
  @HttpCode(201)
  @RequierePermiso('proformas.crear')
  async crear(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<Proforma> {
    return this.proformas.crear(sesion, validar(datosProformaSchema, cuerpo));
  }

  /** Borrador nuevo con los mismos productos y el último precio del cliente. */
  @Post(':id/duplicar')
  @HttpCode(201)
  @RequierePermiso('proformas.crear')
  async duplicar(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Proforma> {
    return this.proformas.duplicar(sesion, validar(idSchema, id));
  }

  /** Las propias con "proformas.crear"; las de otros, además, con "proformas.editar". */
  @Put(':id')
  @RequierePermiso('proformas.crear')
  async editar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    return this.proformas.editar(
      sesion,
      validar(idSchema, id),
      validar(datosProformaSchema, cuerpo),
    );
  }

  /** Borrador → Emitida, sin aprobación previa. Las propias, o las de otros con "proformas.editar". */
  @Post(':id/emitir')
  @HttpCode(200)
  @RequierePermiso('proformas.crear')
  async emitir(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    const idValido = validar(idSchema, id);
    const { actualizadoEn } = validar(emisionProformaSchema, cuerpo);
    return this.proformas.emitir(sesion, idValido, actualizadoEn);
  }

  /** Descuento sobre el tope: lo aprueba otra persona con "proformas.aprobar_descuentos". */
  @Post(':id/aprobar-descuento')
  @HttpCode(200)
  @RequierePermiso('proformas.aprobar_descuentos')
  async aprobarDescuento(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    const idValido = validar(idSchema, id);
    const { actualizadoEn } = validar(aprobacionDescuentoSchema, cuerpo);
    return this.proformas.aprobarDescuento(sesion, idValido, actualizadoEn);
  }

  @Post(':id/anular')
  @HttpCode(200)
  @RequierePermiso('proformas.anular')
  async anular(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    const idValido = validar(idSchema, id);
    return this.proformas.anular(sesion, idValido, validar(anulacionProformaSchema, cuerpo).motivo);
  }
}
