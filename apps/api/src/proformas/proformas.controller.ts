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
  aprobacionProformaSchema,
  consultaPrecioSugeridoSchema,
  rechazoProformaSchema,
  datosProformaSchema,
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

  /** PDF para ver o descargar. Sin aprobar o anulada, lleva marca de agua. */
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

  /** Borrador → Por aprobar. Las propias, o las de otros con "proformas.editar". */
  @Post(':id/enviar')
  @HttpCode(200)
  @RequierePermiso('proformas.crear')
  async enviar(@Sesion() sesion: SesionValidada, @Param('id') id: string): Promise<Proforma> {
    return this.proformas.enviar(sesion, validar(idSchema, id));
  }

  @Post(':id/aprobar')
  @HttpCode(200)
  @RequierePermiso('proformas.aprobar')
  async aprobar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    const idValido = validar(idSchema, id);
    const { actualizadoEn } = validar(aprobacionProformaSchema, cuerpo);
    return this.proformas.aprobar(sesion, idValido, actualizadoEn);
  }

  @Post(':id/rechazar')
  @HttpCode(200)
  @RequierePermiso('proformas.aprobar')
  async rechazar(
    @Sesion() sesion: SesionValidada,
    @Param('id') id: string,
    @Body() cuerpo: unknown,
  ): Promise<Proforma> {
    const idValido = validar(idSchema, id);
    const { actualizadoEn, motivo } = validar(rechazoProformaSchema, cuerpo);
    return this.proformas.rechazar(sesion, idValido, actualizadoEn, motivo);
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
