import { ConflictException } from '@nestjs/common';
import { CODIGO_ROL_ADMINISTRADOR } from '@lotiva/shared';
import type { Transaccion } from '../base-datos/base-datos.service.js';

/**
 * Impide dejar a una empresa sin Administrador activo.
 * Bloquea las filas de los Administradores hasta el fin de la transacción, así
 * dos cambios simultáneos no pueden quitar a los dos últimos a la vez.
 */
export async function asegurarOtroAdministrador(
  tx: Transaccion,
  empresaId: string,
  usuarioQueSale: string,
): Promise<void> {
  const administradores = await tx.$queryRaw<{ usuario_id: string }[]>`
    SELECT m.usuario_id
      FROM lotiva.membresias m
      JOIN lotiva.roles r ON r.id = m.rol_id AND r.empresa_id = m.empresa_id
     WHERE m.empresa_id = ${empresaId}::uuid
       AND m.activa
       AND r.codigo = ${CODIGO_ROL_ADMINISTRADOR}
       FOR UPDATE OF m`;
  if (!administradores.some((fila) => fila.usuario_id !== usuarioQueSale)) {
    throw new ConflictException('La empresa debe tener al menos un Administrador activo');
  }
}
