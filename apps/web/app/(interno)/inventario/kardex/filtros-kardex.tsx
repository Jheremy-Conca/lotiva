'use client';

import { ETIQUETAS_TIPOS_MOVIMIENTO, TIPOS_MOVIMIENTO, type Almacen } from '@lotiva/shared';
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
import { buscarProductosParaProforma } from '../../../acciones';
import { Buscador } from '../../proformas/buscador';

const TODOS = 'todos';

export interface FiltrosKardex {
  productoId: string;
  almacenId: string;
  lote: string;
  tipo: string;
  desde: string;
  hasta: string;
}

/** Elegir el producto del kardex. Al elegirlo se abre su kardex sin filtros. */
export function ElegirProducto({ etiqueta }: { etiqueta: string }) {
  const router = useRouter();
  return (
    <div className="max-w-xl">
      <Buscador
        id="kardex-producto"
        etiqueta={etiqueta}
        placeholder="Escribe el código o el nombre"
        buscar={buscarProductosParaProforma}
        elegir={(p) => {
          router.push(`/inventario/kardex?productoId=${p.id}`);
        }}
        ayuda="Flechas para moverte, Enter para elegir."
        mostrar={(p) => (
          <>
            <span className="tabular-nums text-muted-foreground">{p.codigo}</span>{' '}
            <span className="font-medium">{p.nombre}</span>{' '}
            <span className="text-muted-foreground">({p.unidadBase})</span>
          </>
        )}
      />
    </div>
  );
}

/** Filtros del kardex de un producto. Filtra la API; aquí solo se arma la dirección. */
export function FiltrosKardexFormulario({
  filtros,
  almacenes,
}: {
  filtros: FiltrosKardex;
  almacenes: Almacen[] | null;
}) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);
  const ir = (nuevos: FiltrosKardex) => {
    const parametros = new URLSearchParams();
    for (const [clave, valor] of Object.entries(nuevos) as [string, string][]) {
      if (valor) parametros.set(clave, valor);
    }
    router.push(`/inventario/kardex?${parametros.toString()}`);
  };
  const elegir = (campo: 'almacenId' | 'tipo') => (valor: string) => {
    const nuevos = { ...valores, [campo]: valor === TODOS ? '' : valor };
    setValores(nuevos);
    ir(nuevos);
  };
  const escribir =
    (campo: 'lote' | 'desde' | 'hasta') => (evento: { target: { value: string } }) => {
      setValores({ ...valores, [campo]: evento.target.value });
    };

  return (
    <form
      role="search"
      aria-label="Filtrar el kardex"
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir({ ...valores, lote: valores.lote.trim() });
      }}
    >
      {almacenes && almacenes.length > 1 && (
        <div className="grid w-48 gap-2">
          <Label htmlFor="kardex-almacen">Almacén</Label>
          <Select value={valores.almacenId || TODOS} onValueChange={elegir('almacenId')}>
            <SelectTrigger id="kardex-almacen" className="w-full">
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
      <div className="grid w-52 gap-2">
        <Label htmlFor="kardex-tipo">Movimiento</Label>
        <Select value={valores.tipo || TODOS} onValueChange={elegir('tipo')}>
          <SelectTrigger id="kardex-tipo" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todos</SelectItem>
            {TIPOS_MOVIMIENTO.map((t) => (
              <SelectItem key={t} value={t}>
                {ETIQUETAS_TIPOS_MOVIMIENTO[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid w-32 gap-2">
        <Label htmlFor="kardex-lote">Lote</Label>
        <Input id="kardex-lote" value={valores.lote} onChange={escribir('lote')} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="kardex-desde">Desde</Label>
        <Input id="kardex-desde" type="date" value={valores.desde} onChange={escribir('desde')} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="kardex-hasta">Hasta</Label>
        <Input id="kardex-hasta" type="date" value={valores.hasta} onChange={escribir('hasta')} />
      </div>
      <Button type="submit" variant="outline">
        <Search />
        Filtrar
      </Button>
    </form>
  );
}
