'use client';

import type { RespuestaSesion } from '@lotiva/shared';
import { Check, ChevronsUpDown } from 'lucide-react';
import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cambiarEmpresa, type EstadoAccion } from '../acciones';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

type Empresa = RespuestaSesion['empresas'][number];

export function nombreEmpresa(empresa: Empresa): string {
  return empresa.nombreComercial ?? empresa.razonSocial;
}

/** Para quien pertenece a varias empresas: cambia la empresa con la que trabaja. */
export function SelectorEmpresa({
  empresas,
  activaId,
}: {
  empresas: Empresa[];
  activaId: string | null;
}) {
  const [estado, accion, pendiente] = useActionState(cambiarEmpresa, INICIAL);
  const activa = empresas.find((empresa) => empresa.id === activaId);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="min-w-0"
            disabled={pendiente}
            data-prueba="selector-empresa"
          >
            <span className="truncate">
              {pendiente ? 'Cambiando…' : activa ? nombreEmpresa(activa) : 'Elegir empresa'}
            </span>
            <ChevronsUpDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Cambiar de empresa</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {empresas.map((empresa) => (
            <form key={empresa.id} action={accion}>
              <input type="hidden" name="empresaId" value={empresa.id} />
              <DropdownMenuItem asChild>
                <button type="submit" className="w-full" disabled={empresa.id === activaId}>
                  <span className="flex min-w-0 flex-1 flex-col text-left">
                    <span className="truncate font-medium">{nombreEmpresa(empresa)}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {empresa.razonSocial}
                    </span>
                  </span>
                  {empresa.id === activaId && <Check aria-label="Activa" />}
                </button>
              </DropdownMenuItem>
            </form>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {estado.tipo === 'error' && (
        <span role="alert" className="truncate text-sm text-destructive">
          {estado.mensaje}
        </span>
      )}
    </div>
  );
}
