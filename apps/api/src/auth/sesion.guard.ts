import {
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Permiso } from '@lotiva/shared';
import { PERMISO_REQUERIDO, RUTA_PUBLICA, type PeticionConSesion } from './sesion.js';
import { SesionService } from './sesion.service.js';
import { VerificadorToken } from './verificador-token.js';

/**
 * Guardia de todas las rutas: exige un token válido de Supabase, arma la
 * sesión desde la base de datos y, si la ruta lo pide, comprueba el permiso en
 * la empresa activa. Ocultar un botón en la web no reemplaza esta validación.
 */
@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(VerificadorToken) private readonly verificador: VerificadorToken,
    @Inject(SesionService) private readonly sesiones: SesionService,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const objetivos = [contexto.getHandler(), contexto.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(RUTA_PUBLICA, objetivos)) return true;

    const peticion = contexto.switchToHttp().getRequest<PeticionConSesion>();
    const usuarioId = await this.verificador.verificar(leerToken(peticion));
    const sesion = await this.sesiones.cargar(usuarioId);
    if (!sesion) throw new ForbiddenException('Tu cuenta no está registrada en el sistema');
    peticion.sesion = sesion;

    const permiso = this.reflector.getAllAndOverride<Permiso | undefined>(
      PERMISO_REQUERIDO,
      objetivos,
    );
    if (permiso === undefined) return true;
    if (!sesion.empresaActiva) throw new ForbiddenException('Primero elige una empresa');
    if (!sesion.permisos.includes(permiso)) {
      throw new ForbiddenException('No tienes permiso para esta acción');
    }
    return true;
  }
}

function leerToken(peticion: PeticionConSesion): string {
  const cabecera = peticion.headers['authorization'];
  const valor = Array.isArray(cabecera) ? cabecera[0] : cabecera;
  const [tipo, token] = valor?.split(' ') ?? [];
  if (tipo?.toLowerCase() !== 'bearer' || !token) {
    throw new UnauthorizedException('Inicia sesión para continuar');
  }
  return token;
}
