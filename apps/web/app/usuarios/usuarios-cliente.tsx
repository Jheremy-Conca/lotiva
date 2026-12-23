'use client';

import { ROLES_BASE, type Miembro } from '@lotiva/shared';
import { useActionState, useState } from 'react';
import { cambiarActivoMiembro, cambiarRolMiembro, invitar, type EstadoAccion } from '../acciones';
import { Aviso, Boton, Campo } from '../componentes/ui';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

function SelectorRol({
  nombre,
  valor,
  onChange,
}: {
  nombre: string;
  valor: string;
  onChange?: (valor: string) => void;
}) {
  return (
    <select
      name={nombre}
      value={valor}
      onChange={(evento) => onChange?.(evento.target.value)}
      className="rounded-md border border-input bg-transparent px-2 py-1.5 text-sm"
    >
      {Object.entries(ROLES_BASE).map(([codigo, rol]) => (
        <option key={codigo} value={codigo}>
          {rol.nombre}
        </option>
      ))}
    </select>
  );
}

export function FormularioInvitacion() {
  const [estado, accion, pendiente] = useActionState(invitar, INICIAL);
  const [rol, setRol] = useState('vendedor');
  return (
    <form action={accion}>
      {estado.tipo !== 'inicial' && <Aviso tipo={estado.tipo}>{estado.mensaje}</Aviso>}
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" name="nombre" required maxLength={120} />
        <Campo etiqueta="Correo" name="correo" type="email" required />
      </div>
      <div className="flex items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-foreground">Rol</span>
          <SelectorRol nombre="rolCodigo" valor={rol} onChange={setRol} />
        </label>
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? 'Enviando…' : 'Enviar invitación'}
        </Boton>
      </div>
    </form>
  );
}

/** Cambiar rol y desactivar/reactivar a un miembro. Desactivar pide confirmación. */
export function AccionesMiembro({ miembro, esUno }: { miembro: Miembro; esUno: boolean }) {
  const [rol, setRol] = useState(miembro.rol.codigo);
  const [confirmando, setConfirmando] = useState(false);
  const [estadoRol, accionRol, cambiandoRol] = useActionState(cambiarRolMiembro, INICIAL);
  const [estadoActivo, accionActivo, cambiandoActivo] = useActionState(
    cambiarActivoMiembro,
    INICIAL,
  );
  const error = [estadoRol, estadoActivo].find((estado) => estado.tipo === 'error');

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <form action={accionRol} className="flex items-center gap-2">
          <input type="hidden" name="usuarioId" value={miembro.usuarioId} />
          <SelectorRol nombre="rolCodigo" valor={rol} onChange={setRol} />
          {rol !== miembro.rol.codigo && (
            <Boton type="submit" disabled={cambiandoRol}>
              {cambiandoRol ? 'Guardando…' : 'Guardar'}
            </Boton>
          )}
        </form>

        {!esUno && (
          <form action={accionActivo} className="flex items-center gap-2">
            <input type="hidden" name="usuarioId" value={miembro.usuarioId} />
            <input type="hidden" name="activa" value={miembro.activa ? 'no' : 'si'} />
            {miembro.activa && !confirmando ? (
              <Boton
                type="button"
                variante="secundario"
                onClick={() => {
                  setConfirmando(true);
                }}
              >
                Desactivar
              </Boton>
            ) : miembro.activa ? (
              <>
                <span className="text-sm">¿Desactivar a {miembro.nombre}?</span>
                <Boton type="submit" disabled={cambiandoActivo}>
                  Sí, desactivar
                </Boton>
                <Boton
                  type="button"
                  variante="secundario"
                  onClick={() => {
                    setConfirmando(false);
                  }}
                >
                  No
                </Boton>
              </>
            ) : (
              <Boton type="submit" variante="secundario" disabled={cambiandoActivo}>
                Reactivar
              </Boton>
            )}
          </form>
        )}
      </div>
      {error && <Aviso tipo="error">{error.mensaje}</Aviso>}
    </div>
  );
}
