'use client';

import { diaEnLima, sumarDias } from '@lotiva/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const ATAJOS = [
  ['Hoy', 0],
  ['Mañana', 1],
  ['En 3 días', 3],
  ['En una semana', 7],
] as const;

/** Fecha de la próxima acción, con atajos grandes para tocar desde el celular. */
export function FechaRapida({
  id,
  valor,
  cambiar,
  vacioEsHoy = false,
}: {
  id: string;
  valor: string;
  cambiar: (valor: string) => void;
  /** Si se deja vacía, la API pone hoy. */
  vacioEsHoy?: boolean;
}) {
  const hoy = diaEnLima(new Date());
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Fecha de la próxima acción</Label>
      <Input
        id={id}
        type="date"
        min={hoy}
        value={valor}
        aria-describedby={vacioEsHoy ? `${id}-ayuda` : undefined}
        onChange={(evento) => {
          cambiar(evento.target.value);
        }}
      />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atajos de fecha">
        {ATAJOS.map(([texto, dias]) => {
          const dia = sumarDias(hoy, dias);
          return (
            <Button
              key={texto}
              type="button"
              size="sm"
              variant={valor === dia ? 'default' : 'outline'}
              onClick={() => {
                cambiar(dia);
              }}
            >
              {texto}
            </Button>
          );
        })}
      </div>
      {vacioEsHoy && (
        <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
          Vacía: hoy.
        </p>
      )}
    </div>
  );
}
