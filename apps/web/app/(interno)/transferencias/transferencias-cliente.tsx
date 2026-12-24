'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Búsqueda por número o nota. La hace la API. */
export function BuscarTransferencias({ busqueda }: { busqueda: string }) {
  const router = useRouter();
  const [valor, setValor] = useState(busqueda);
  return (
    <form
      role="search"
      aria-label="Buscar transferencias"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        const parametros = new URLSearchParams();
        if (valor.trim()) parametros.set('busqueda', valor.trim());
        router.push(`/transferencias?${parametros.toString()}`);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="transferencias-busqueda">Buscar</Label>
        <Input
          id="transferencias-busqueda"
          placeholder="Número o nota"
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
