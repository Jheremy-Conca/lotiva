'use client';

import { ESTADOS_PROFORMA, ETIQUETAS_ESTADOS_PROFORMA } from '@lotiva/shared';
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

export interface FiltrosProformas {
  busqueda: string;
  estado: string;
  vendedorId: string;
  desde: string;
  hasta: string;
}

/** Búsqueda y filtros del listado. La búsqueda la hace la API. */
export function FiltrosProformas({
  filtros,
  vendedores,
}: {
  filtros: FiltrosProformas;
  vendedores: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosProformas) => {
    const parametros = new URLSearchParams();
    for (const [clave, valor] of Object.entries(nuevos) as [string, string][]) {
      const limpio = valor.trim();
      if (limpio) parametros.set(clave, limpio);
    }
    router.push(`/proformas?${parametros.toString()}`);
  };
  const cambiar = (clave: keyof FiltrosProformas, valor: string, buscarYa: boolean) => {
    const nuevos = { ...valores, [clave]: valor };
    setValores(nuevos);
    if (buscarYa) ir(nuevos);
  };

  return (
    <form
      role="search"
      aria-label="Buscar proformas"
      className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_9rem_10rem_9.5rem_9.5rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="proformas-busqueda">Buscar</Label>
        <Input
          id="proformas-busqueda"
          placeholder="Número, cliente, RUC o DNI"
          value={valores.busqueda}
          onChange={(evento) => {
            cambiar('busqueda', evento.target.value, false);
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="proformas-estado">Estado</Label>
        <Select
          value={valores.estado || TODOS}
          onValueChange={(valor) => {
            cambiar('estado', valor === TODOS ? '' : valor, true);
          }}
        >
          <SelectTrigger id="proformas-estado" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {ESTADOS_PROFORMA.map((estado) => (
              <SelectItem key={estado} value={estado}>
                {ETIQUETAS_ESTADOS_PROFORMA[estado]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="proformas-vendedor">Vendedor</Label>
        <Select
          value={valores.vendedorId || TODOS}
          onValueChange={(valor) => {
            cambiar('vendedorId', valor === TODOS ? '' : valor, true);
          }}
        >
          <SelectTrigger id="proformas-vendedor" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {vendedores.map((persona) => (
              <SelectItem key={persona.id} value={persona.id}>
                {persona.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="proformas-desde">Emitida desde</Label>
        <Input
          id="proformas-desde"
          type="date"
          value={valores.desde}
          onChange={(evento) => {
            cambiar('desde', evento.target.value, false);
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="proformas-hasta">Hasta</Label>
        <Input
          id="proformas-hasta"
          type="date"
          value={valores.hasta}
          onChange={(evento) => {
            cambiar('hasta', evento.target.value, false);
          }}
        />
      </div>
      <Button type="submit" variant="outline">
        <Search />
        Buscar
      </Button>
    </form>
  );
}
