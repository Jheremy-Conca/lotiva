import {
  SetMetadata,
  createParamDecorator,
  type CustomDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import type { Permiso, RespuestaSesion } from '@lotiva/shared';

/** Sesión validada por la API en cada petición. Nunca sale de datos del navegador. */
export type SesionValidada = RespuestaSesion;

export interface PeticionConSesion {
  headers: Record<string, string | string[] | undefined>;
  sesion?: SesionValidada;
}

export const RUTA_PUBLICA = 'lotiva:ruta-publica';
export const PERMISO_REQUERIDO = 'lotiva:permiso-requerido';

/** La ruta no pide sesión (por ejemplo, /salud). */
export const Publica = (): CustomDecorator => SetMetadata(RUTA_PUBLICA, true);

/** La ruta pide una empresa activa y este permiso en ella. */
export const RequierePermiso = (permiso: Permiso): CustomDecorator =>
  SetMetadata(PERMISO_REQUERIDO, permiso);

/** Entrega la sesión validada al controlador. */
export const Sesion = createParamDecorator((_dato: unknown, contexto: ExecutionContext) => {
  const sesion = contexto.switchToHttp().getRequest<PeticionConSesion>().sesion;
  if (!sesion) throw new Error('Ruta sin sesión: falta el guardia de sesión');
  return sesion;
});

/** Empresa y usuario de la sesión, para abrir una transacción con RLS. */
export function contextoEmpresa(sesion: SesionValidada): { empresaId: string; usuarioId: string } {
  if (!sesion.empresaActiva) throw new Error('La operación requiere una empresa activa');
  return { empresaId: sesion.empresaActiva.id, usuarioId: sesion.usuario.id };
}
