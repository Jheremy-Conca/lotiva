'use client';

import type { RespuestaSesion } from '@lotiva/shared';
import { useActionState } from 'react';
import { cambiarEmpresa, type EstadoAccion } from '../acciones';
import { nombreEmpresa } from '../componentes/selector-empresa';
import { Aviso, Boton } from '../componentes/ui';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

type Empresa = RespuestaSesion['empresas'][number];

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
      <ul className="divide-y divide-border rounded-md border">
        {empresas.map((empresa) => (
          <li key={empresa.id}>
            <form action={accion} className="flex items-center justify-between gap-3 px-4 py-3">
              <input type="hidden" name="empresaId" value={empresa.id} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{nombreEmpresa(empresa)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {empresa.razonSocial}
                </span>
              </span>
              {empresa.id === activaId ? (
                <span className="text-sm text-exito">Activa</span>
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
