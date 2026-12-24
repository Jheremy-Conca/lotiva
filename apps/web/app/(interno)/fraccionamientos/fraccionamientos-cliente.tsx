'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Búsqueda por número, producto o lote. La hace la API. */
export function BuscarFraccionamientos({ busqueda }: { busqueda: string }) {
  const router = useRouter();
  const [valor, setValor] = useState(busqueda);
  return (
    <form
      role="search"
      aria-label="Buscar fraccionamientos"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        const parametros = new URLSearchParams();
        if (valor.trim()) parametros.set('busqueda', valor.trim());
        router.push(`/fraccionamientos?${parametros.toString()}`);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="fraccionamientos-busqueda">Buscar</Label>
        <Input
          id="fraccionamientos-busqueda"
          placeholder="Número, producto o lote"
          value={valor}
          onChange={(evento) => {
            setValor(evento.target.value);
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
