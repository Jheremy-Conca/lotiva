'use client';

import {
  ETIQUETAS_PERMISOS,
  PERMISOS,
  PERMISOS_SOLO_ADMINISTRADOR,
  type RolConPermisos,
} from '@lotiva/shared';
import { useActionState } from 'react';
import { guardarPermisos, type EstadoAccion } from '../acciones';
import { Aviso, Boton } from '../componentes/ui';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

export function FormularioPermisos({
  rol,
  puedeEditar,
}: {
  rol: RolConPermisos;
  puedeEditar: boolean;
}) {
  const [estado, accion, pendiente] = useActionState(guardarPermisos, INICIAL);
  const editable = puedeEditar && rol.editable;
  return (
    <form action={accion}>
      <input type="hidden" name="rolId" value={rol.id} />
      {estado.tipo !== 'inicial' && <Aviso tipo={estado.tipo}>{estado.mensaje}</Aviso>}
      {!rol.editable && (
        <p className="mb-2 text-sm text-muted-foreground">
          El Administrador siempre tiene todos los permisos.
        </p>
      )}
      <fieldset disabled={!editable} className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">Permisos de {rol.nombre}</legend>
        {PERMISOS.map((permiso) => {
          // Lo bloquea la API; aquí solo se muestra la casilla deshabilitada.
          const soloAdministrador = PERMISOS_SOLO_ADMINISTRADOR.includes(permiso);
          return (
            <label key={permiso} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="permisos"
                value={permiso}
                defaultChecked={rol.permisos.includes(permiso)}
                disabled={soloAdministrador}
                className="size-4"
              />
              {ETIQUETAS_PERMISOS[permiso]}
              {soloAdministrador && rol.editable && (
                <span className="text-xs text-muted-foreground">(solo Administrador)</span>
              )}
            </label>
          );
        })}
      </fieldset>
      {editable && (
        <Boton type="submit" disabled={pendiente} className="mt-3">
          {pendiente ? 'Guardando…' : 'Guardar permisos'}
        </Boton>
      )}
    </form>
  );
}
