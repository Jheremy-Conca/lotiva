'use client';

import type { VistaBandeja } from '@lotiva/shared';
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

/** Búsqueda y, para quien ve las de todos, filtro por vendedor. Lo filtra la API. */
export function FiltrosSolicitudes({
  vista,
  busqueda,
  vendedorId,
  vendedores,
}: {
  vista: VistaBandeja;
  busqueda: string;
  vendedorId: string;
  vendedores: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [texto, setTexto] = useState(busqueda);
  const ir = (nuevoTexto: string, nuevoVendedor: string) => {
    const parametros = new URLSearchParams({ vista });
    if (nuevoTexto.trim()) parametros.set('busqueda', nuevoTexto.trim());
    if (nuevoVendedor) parametros.set('vendedorId', nuevoVendedor);
    router.push(`/solicitudes?${parametros.toString()}`);
  };
  return (
    <form
      role="search"
      aria-label="Buscar solicitudes"
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(texto, vendedorId);
      }}
    >
      <div className="grid min-w-48 flex-1 gap-2">
        <Label htmlFor="solicitudes-busqueda">Buscar</Label>
        <Input
          id="solicitudes-busqueda"
          type="search"
          placeholder="Cliente, RUC/DNI o texto del mensaje"
          value={texto}
          onChange={(evento) => {
            setTexto(evento.target.value);
          }}
        />
      </div>
      {vendedores.length > 0 && (
        <div className="grid w-full gap-2 sm:w-52">
          <Label htmlFor="solicitudes-vendedor">Vendedor</Label>
          <Select
            value={vendedorId || TODOS}
            onValueChange={(valor) => {
              ir(texto, valor === TODOS ? '' : valor);
            }}
          >
            <SelectTrigger id="solicitudes-vendedor" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos</SelectItem>
              {vendedores.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <Button type="submit" variant="outline">
        <Search />
        Buscar
      </Button>
    </form>
  );
}
