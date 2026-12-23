'use client';

import type { Cliente } from '@lotiva/shared';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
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
import { cambiarActivoCliente } from '../../acciones';

// La lista de opciones no admite un valor vacío: "todos" equivale a sin filtro.
const TODOS = 'todos';

const ESTADOS = [
  { valor: 'activos', texto: 'Activos' },
  { valor: 'desactivados', texto: 'Desactivados' },
  { valor: 'todos', texto: 'Todos' },
] as const;

export interface FiltrosClientes {
  busqueda: string;
  vendedorId: string;
  estado: string;
}

/** Búsqueda y filtros del listado. La búsqueda la hace la API. */
export function FiltrosClientes({
  filtros,
  vendedores,
}: {
  filtros: FiltrosClientes;
  vendedores: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosClientes) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.vendedorId) parametros.set('vendedorId', nuevos.vendedorId);
    if (nuevos.estado && nuevos.estado !== 'activos') parametros.set('estado', nuevos.estado);
    router.push(`/clientes?${parametros.toString()}`);
  };

  return (
    <form
      role="search"
      aria-label="Buscar clientes"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_12rem_10rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="clientes-busqueda">Buscar</Label>
        <Input
          id="clientes-busqueda"
          placeholder="Nombre, RUC o DNI"
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="clientes-vendedor">Vendedor</Label>
        <Select
          value={valores.vendedorId || TODOS}
          onValueChange={(valor) => {
            const nuevos = { ...valores, vendedorId: valor === TODOS ? '' : valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="clientes-vendedor" className="w-full">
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
        <Label htmlFor="clientes-estado">Estado</Label>
        <Select
          value={valores.estado || 'activos'}
          onValueChange={(valor) => {
            const nuevos = { ...valores, estado: valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="clientes-estado" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ESTADOS.map((estado) => (
              <SelectItem key={estado.valor} value={estado.valor}>
                {estado.texto}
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

/** Desactivar (con confirmación) o reactivar un cliente. */
export function EstadoCliente({ cliente }: { cliente: Cliente }) {
  const [guardando, iniciar] = useTransition();
  const cambiar = (activo: boolean) => {
    iniciar(async () => {
      const respuesta = await cambiarActivoCliente(cliente.id, { activo });
      if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
      else toast.error(respuesta.mensaje);
    });
  };

  if (!cliente.activo) {
    return (
      <Button
        variant="outline"
        disabled={guardando}
        onClick={() => {
          cambiar(true);
        }}
      >
        {guardando ? 'Reactivando…' : 'Reactivar cliente'}
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={guardando}>
          {guardando ? 'Desactivando…' : 'Desactivar cliente'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Desactivar a {cliente.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Ya no aparecerá en la lista de clientes activos. Sus datos y su historial se conservan,
            y se puede reactivar cuando quieras.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              cambiar(false);
            }}
          >
            Sí, desactivar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
