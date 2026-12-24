import {
  Body,
  Catch,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  PayloadTooLargeException,
  Put,
  StreamableFile,
  UploadedFile,
  UseFilters,
  UseInterceptors,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  LOGO_TAMANO_MAXIMO,
  cambioEmpresaSchema,
  cambioOpcionesVentasSchema,
  opcionesInventarioSchema,
  type DatosEmpresa,
  type OpcionesVentas,
} from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { EmpresaService, type ArchivoSubido } from './empresa.service.js';

/** El límite de tamaño lo aplica la lectura del archivo; aquí se da el mensaje en español. */
@Catch(PayloadTooLargeException)
class LogoMuyGrande implements ExceptionFilter {
  catch(_error: PayloadTooLargeException, host: ArgumentsHost): void {
    host
      .switchToHttp()
      .getResponse<{ status(codigo: number): { json(cuerpo: unknown): void } }>()
      .status(413)
      .json({ statusCode: 413, message: 'El logo debe pesar como máximo 1 MB' });
  }
}

@Controller('empresa')
export class EmpresaController {
  constructor(@Inject(EmpresaService) private readonly empresa: EmpresaService) {}

  @Get()
  @RequierePermiso('empresa.ver')
  async ver(@Sesion() sesion: SesionValidada): Promise<DatosEmpresa> {
    return this.empresa.ver(sesion);
  }

  @Put()
  @RequierePermiso('empresa.editar')
  async editar(@Sesion() sesion: SesionValidada, @Body() cuerpo: unknown): Promise<DatosEmpresa> {
    return this.empresa.editar(sesion, validar(cambioEmpresaSchema, cuerpo));
  }

  /** El logo lo ve todo miembro de la empresa: aparece en el menú de arriba. */
  @Put('inventario')
  @RequierePermiso('empresa.editar')
  async opcionesInventario(
    @Sesion() sesion: SesionValidada,
    @Body() cuerpo: unknown,
  ): Promise<DatosEmpresa> {
    return this.empresa.opcionesInventario(sesion, validar(opcionesInventarioSchema, cuerpo));
  }

  /** Las ve todo el que ve la empresa: el vendedor necesita saber el tope de descuento. */
  @Get('ventas')
  @RequierePermiso('empresa.ver')
  async verOpcionesVentas(@Sesion() sesion: SesionValidada): Promise<OpcionesVentas> {
    return this.empresa.verOpcionesVentas(sesion);
  }

  @Put('ventas')
  @RequierePermiso('empresa.editar')
  async opcionesVentas(
    @Sesion() sesion: SesionValidada,
    @Body() cuerpo: unknown,
  ): Promise<OpcionesVentas> {
    return this.empresa.opcionesVentas(sesion, validar(cambioOpcionesVentasSchema, cuerpo));
  }

  @Get('logo')
  async logo(@Sesion() sesion: SesionValidada): Promise<StreamableFile> {
    if (!sesion.empresaActiva) throw new ForbiddenException('Primero elige una empresa');
    const archivo = await this.empresa.descargarLogo(sesion);
    return new StreamableFile(archivo.datos, { type: archivo.tipo });
  }

  @Put('logo')
  @RequierePermiso('empresa.editar')
  @UseFilters(LogoMuyGrande)
  @UseInterceptors(FileInterceptor('logo', { limits: { fileSize: LOGO_TAMANO_MAXIMO, files: 1 } }))
  async subirLogo(
    @Sesion() sesion: SesionValidada,
    @UploadedFile() archivo: ArchivoSubido | undefined,
  ): Promise<DatosEmpresa> {
    return this.empresa.subirLogo(sesion, archivo);
  }

  @Delete('logo')
  @RequierePermiso('empresa.editar')
  async quitarLogo(@Sesion() sesion: SesionValidada): Promise<DatosEmpresa> {
    return this.empresa.quitarLogo(sesion);
  }
}
