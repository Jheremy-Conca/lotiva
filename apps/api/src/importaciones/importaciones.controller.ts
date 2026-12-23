import {
  Body,
  Catch,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  PayloadTooLargeException,
  Post,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  IMPORTACION_TAMANO_MAXIMO,
  TIPOS_IMPORTACION,
  huellaSchema,
  type ResultadoImportacion,
  type TipoImportacion,
  type VistaPreviaImportacion,
} from '@lotiva/shared';
import { z } from 'zod';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ImportacionesService, type ArchivoSubido } from './importaciones.service.js';
import { crearPlantilla } from './plantilla.js';

const tipoSchema = z.enum(TIPOS_IMPORTACION, { error: 'Tipo de importación no válido' });
const confirmacionSchema = z.object({ huella: huellaSchema });

/** El límite de tamaño lo aplica la lectura del archivo; aquí se da el mensaje en español. */
@Catch(PayloadTooLargeException)
class ArchivoMuyGrande implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost): void {
    host
      .switchToHttp()
      .getResponse<{ status(codigo: number): { json(cuerpo: unknown): void } }>()
      .status(413)
      .json({ statusCode: 413, message: 'El archivo debe pesar como máximo 5 MB' });
  }
}

const subirArchivo = FileInterceptor('archivo', {
  limits: { fileSize: IMPORTACION_TAMANO_MAXIMO, files: 1, fields: 2 },
});

@Controller('importaciones')
@RequierePermiso('importaciones.usar')
export class ImportacionesController {
  constructor(@Inject(ImportacionesService) private readonly importaciones: ImportacionesService) {}

  @Get(':tipo/plantilla')
  async plantilla(@Param('tipo') tipo: string): Promise<StreamableFile> {
    const valido: TipoImportacion = validar(tipoSchema, tipo);
    return new StreamableFile(await crearPlantilla(valido), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="plantilla-${valido}.xlsx"`,
    });
  }

  /** Revisa el archivo y muestra qué pasaría con cada fila. No guarda nada. */
  @Post(':tipo/vista-previa')
  @HttpCode(200)
  @UseFilters(ArchivoMuyGrande)
  @UseInterceptors(subirArchivo)
  async vistaPrevia(
    @Sesion() sesion: SesionValidada,
    @Param('tipo') tipo: string,
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ): Promise<VistaPreviaImportacion> {
    return this.importaciones.vistaPrevia(sesion, validar(tipoSchema, tipo), archivo);
  }

  @Post(':tipo/confirmar')
  @UseFilters(ArchivoMuyGrande)
  @UseInterceptors(subirArchivo)
  async confirmar(
    @Sesion() sesion: SesionValidada,
    @Param('tipo') tipo: string,
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @Body() cuerpo: unknown,
  ): Promise<ResultadoImportacion> {
    const { huella } = validar(confirmacionSchema, cuerpo);
    return this.importaciones.confirmar(sesion, validar(tipoSchema, tipo), archivo, huella);
  }
}
