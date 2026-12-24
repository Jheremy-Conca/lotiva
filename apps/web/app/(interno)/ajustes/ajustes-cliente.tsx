'use client';

import { ETIQUETAS_TIPOS_AJUSTE, TIPOS_AJUSTE } from '@lotiva/shared';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// La lista de opciones no admite un valor vacío: "todos" equivale a sin filtro.
const TODOS = 'todos';

export interface FiltrosAjustes {
  busqueda: string;
  tipo: string;
}

/** Búsqueda y filtro de tipo. La búsqueda la hace la API. */
export function FiltrosAjustes({ filtros }: { filtros: FiltrosAjustes }) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosAjustes) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.tipo) parametros.set('tipo', nuevos.tipo);
    router.push(`/ajustes?${parametros.toString()}`);
  };

  return (
    <form
      role="search"
      aria-label="Buscar ajustes"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="ajustes-busqueda">Buscar</Label>
        <Input
          id="ajustes-busqueda"
          placeholder="Número o motivo"
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ajustes-tipo">Tipo</Label>
        <Select
          value={valores.tipo || TODOS}
          onValueChange={(valor) => {
            const nuevos = { ...valores, tipo: valor === TODOS ? '' : valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="ajustes-tipo" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {TIPOS_AJUSTE.map((tipo) => (
              <SelectItem key={tipo} value={tipo}>
                {ETIQUETAS_TIPOS_AJUSTE[tipo]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" variant="outline">
        <Search />
        Buscar
      </Button>
    </form>
  );
}
