import { Controller, Get, Inject, Query } from '@nestjs/common';
import {
  consultaDisponibleSchema,
  type RespuestaDisponible,
  filtroKardexSchema,
  filtroLotesSchema,
  filtroStockSchema,
  type RespuestaKardex,
  type RespuestaLotes,
  type RespuestaStock,
} from '@lotiva/shared';
import { RequierePermiso, Sesion, type SesionValidada } from '../auth/sesion.js';
import { validar } from '../comun/validar.js';
import { ExistenciasService } from './existencias.service.js';
import { KardexService } from './kardex.service.js';

/** Consultas de stock y kardex. Todos los roles las ven; los costos, solo quien tiene permiso. */
@Controller('inventario')
export class ExistenciasController {
  constructor(
    @Inject(ExistenciasService) private readonly existencias: ExistenciasService,
    @Inject(KardexService) private readonly kardexService: KardexService,
  ) {}

  @Get('stock')
  @RequierePermiso('inventario.ver')
  async stock(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaStock> {
    return this.existencias.stock(sesion, validar(filtroStockSchema, consulta));
  }

  /** Disponible para vender por producto, sumando los almacenes activos (para las proformas). */
  @Get('disponible')
  @RequierePermiso('inventario.ver')
  async disponible(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaDisponible> {
    return this.existencias.disponible(
      sesion,
      validar(consultaDisponibleSchema, consulta).productoIds,
    );
  }

  @Get('lotes')
  @RequierePermiso('inventario.ver')
  async lotes(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaLotes> {
    return this.existencias.lotes(sesion, validar(filtroLotesSchema, consulta));
  }

  @Get('kardex')
  @RequierePermiso('inventario.ver')
  async kardex(
    @Sesion() sesion: SesionValidada,
    @Query() consulta: unknown,
  ): Promise<RespuestaKardex> {
    return this.kardexService.listar(sesion, validar(filtroKardexSchema, consulta));
  }
}
