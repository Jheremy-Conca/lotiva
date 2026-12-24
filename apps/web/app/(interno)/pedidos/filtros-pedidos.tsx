'use client';

import { ESTADOS_PEDIDO, ETIQUETAS_ESTADOS_PEDIDO } from '@lotiva/shared';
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

const TODOS = 'todos';

/** Búsqueda y filtro de estado. La búsqueda la hace la API. */
export function FiltrosPedidos({ busqueda, estado }: { busqueda: string; estado: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState(busqueda);
  const ir = (nuevoTexto: string, nuevoEstado: string) => {
    const parametros = new URLSearchParams();
    if (nuevoTexto.trim()) parametros.set('busqueda', nuevoTexto.trim());
    if (nuevoEstado) parametros.set('estado', nuevoEstado);
    router.push(`/pedidos?${parametros.toString()}`);
  };
  return (
    <form
      role="search"
      aria-label="Buscar pedidos"
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(texto, estado);
      }}
    >
      <div className="grid min-w-56 flex-1 gap-2">
        <Label htmlFor="pedidos-busqueda">Buscar</Label>
        <Input
          id="pedidos-busqueda"
          placeholder="Número de pedido o proforma, cliente o RUC/DNI"
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
          }}
        />
      </div>
      <div className="grid w-48 gap-2">
        <Label htmlFor="pedidos-estado">Estado</Label>
        <Select
          value={estado || TODOS}
          onValueChange={(valor) => {
            ir(texto, valor === TODOS ? '' : valor);
          }}
        >
          <SelectTrigger id="pedidos-estado" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {ESTADOS_PEDIDO.map((e) => (
              <SelectItem key={e} value={e}>
                {ETIQUETAS_ESTADOS_PEDIDO[e]}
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
