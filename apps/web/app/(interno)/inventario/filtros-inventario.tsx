'use client';

import { ETIQUETAS_FILTROS_VENCIMIENTO, FILTROS_VENCIMIENTO, type Almacen } from '@lotiva/shared';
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

export interface Filtros {
  busqueda: string;
  almacenId: string;
  vence: string;
}

/**
 * Búsqueda y filtros del stock y de los lotes. El filtro de almacén aparece si se pueden
 * listar los almacenes; el de vencimiento, solo en lotes. La búsqueda la hace la API.
 */
export function FiltrosInventario({
  ruta,
  filtros,
  almacenes,
  conVencimiento,
  ayuda,
}: {
  ruta: string;
  filtros: Filtros;
  almacenes: Almacen[] | null;
  conVencimiento: boolean;
  ayuda: string;
}) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: Filtros) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.almacenId) parametros.set('almacenId', nuevos.almacenId);
    if (nuevos.vence) parametros.set('vence', nuevos.vence);
    router.push(`${ruta}?${parametros.toString()}`);
  };
  const elegir = (campo: 'almacenId' | 'vence') => (valor: string) => {
    const nuevos = { ...valores, [campo]: valor === TODOS ? '' : valor };
    setValores(nuevos);
    ir(nuevos);
  };

  return (
    <form
      role="search"
      aria-label="Buscar en el inventario"
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid min-w-56 flex-1 gap-2">
        <Label htmlFor="inventario-busqueda">Buscar</Label>
        <Input
          id="inventario-busqueda"
          placeholder={ayuda}
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      {almacenes && almacenes.length > 1 && (
        <div className="grid w-52 gap-2">
          <Label htmlFor="inventario-almacen">Almacén</Label>
          <Select value={valores.almacenId || TODOS} onValueChange={elegir('almacenId')}>
            <SelectTrigger id="inventario-almacen" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos</SelectItem>
              {almacenes.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.nombre}
                  {a.activo ? '' : ' (desactivado)'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {conVencimiento && (
        <div className="grid w-52 gap-2">
          <Label htmlFor="inventario-vence">Vencimiento</Label>
          <Select value={valores.vence || TODOS} onValueChange={elegir('vence')}>
            <SelectTrigger id="inventario-vence" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos</SelectItem>
              {FILTROS_VENCIMIENTO.map((f) => (
                <SelectItem key={f} value={f}>
                  {ETIQUETAS_FILTROS_VENCIMIENTO[f]}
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
