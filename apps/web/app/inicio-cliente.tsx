'use client';

import { ROLES_BASE, type RespuestaSesion } from '@lotiva/shared';
import { useActionState } from 'react';
import { cambiarEmpresa, invitar, type EstadoAccion } from './acciones';
import { Aviso, Boton, Campo } from './componentes/ui';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

type Empresa = RespuestaSesion['empresas'][number];

function nombreEmpresa(empresa: Empresa): string {
  return empresa.nombreComercial ?? empresa.razonSocial;
}

export function ElegirEmpresa({
  empresas,
  activaId,
}: {
  empresas: Empresa[];
  activaId: string | null;
}) {
  const [estado, accion, pendiente] = useActionState(cambiarEmpresa, INICIAL);
  return (
    <div>
      {estado.tipo === 'error' && <Aviso tipo="error">{estado.mensaje}</Aviso>}
      <ul className="space-y-2">
        {empresas.map((empresa) => (
          <li key={empresa.id}>
            <form action={accion} className="flex items-center justify-between gap-3">
              <input type="hidden" name="empresaId" value={empresa.id} />
              <span>
                <span className="font-medium">{nombreEmpresa(empresa)}</span>
                <span className="block text-xs text-slate-500">{empresa.razonSocial}</span>
              </span>
              {empresa.id === activaId ? (
                <span className="text-sm text-emerald-700">Activa</span>
              ) : (
                <Boton type="submit" variante="secundario" disabled={pendiente}>
                  {pendiente ? 'Cambiando…' : 'Usar esta'}
                </Boton>
              )}
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FormularioInvitacion() {
  const [estado, accion, pendiente] = useActionState(invitar, INICIAL);
  return (
    <form action={accion}>
      {estado.tipo !== 'inicial' && <Aviso tipo={estado.tipo}>{estado.mensaje}</Aviso>}
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" name="nombre" required maxLength={120} />
        <Campo etiqueta="Correo" name="correo" type="email" required />
      </div>
      <label className="mb-3 block text-sm">
        <span className="mb-1 block font-medium text-slate-700">Rol</span>
        <select
          name="rolCodigo"
          defaultValue="vendedor"
          className="w-full rounded-md border border-slate-300 px-3 py-2"
        >
          {Object.entries(ROLES_BASE).map(([codigo, rol]) => (
            <option key={codigo} value={codigo}>
              {rol.nombre}
            </option>
          ))}
        </select>
      </label>
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? 'Enviando…' : 'Enviar invitación'}
      </Boton>
    </form>
  );
}
