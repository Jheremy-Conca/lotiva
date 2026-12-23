'use client';

import { ESTADOS_ORDEN_COMPRA, ETIQUETAS_ESTADOS_ORDEN_COMPRA } from '@lotiva/shared';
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

export interface FiltrosOrdenes {
  busqueda: string;
  estado: string;
}

/** Búsqueda y filtro de estado. La búsqueda la hace la API. */
export function FiltrosOrdenes({ filtros }: { filtros: FiltrosOrdenes }) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosOrdenes) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.estado) parametros.set('estado', nuevos.estado);
    router.push(`/ordenes-compra?${parametros.toString()}`);
  };

  return (
    <form
      role="search"
      aria-label="Buscar órdenes de compra"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_11rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="ordenes-busqueda">Buscar</Label>
        <Input
          id="ordenes-busqueda"
          placeholder="Número, proveedor o RUC"
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ordenes-estado">Estado</Label>
        <Select
          value={valores.estado || TODOS}
          onValueChange={(valor) => {
            const nuevos = { ...valores, estado: valor === TODOS ? '' : valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="ordenes-estado" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {ESTADOS_ORDEN_COMPRA.map((estado) => (
              <SelectItem key={estado} value={estado}>
                {ETIQUETAS_ESTADOS_ORDEN_COMPRA[estado]}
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
