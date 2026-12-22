'use client';

import type { RespuestaSesion } from '@lotiva/shared';
import { useActionState } from 'react';
import { cambiarEmpresa, type EstadoAccion } from './acciones';
import { Aviso, Boton } from './componentes/ui';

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
