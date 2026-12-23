'use client';

import type { Producto } from '@lotiva/shared';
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
import { cambiarActivoProducto } from '../../acciones';

// La lista de opciones no admite un valor vacío: "todas" equivale a sin filtro.
const TODAS = 'todas';

const ESTADOS = [
  { valor: 'activos', texto: 'Activos' },
  { valor: 'desactivados', texto: 'Desactivados' },
  { valor: 'todos', texto: 'Todos' },
] as const;

export interface FiltrosProductos {
  busqueda: string;
  categoriaId: string;
  estado: string;
}

/** Búsqueda y filtros del listado. La búsqueda la hace la API. */
export function FiltrosProductos({
  filtros,
  categorias,
}: {
  filtros: FiltrosProductos;
  categorias: { id: string; nombre: string }[];
}) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosProductos) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.categoriaId) parametros.set('categoriaId', nuevos.categoriaId);
    if (nuevos.estado && nuevos.estado !== 'activos') parametros.set('estado', nuevos.estado);
    router.push(`/productos?${parametros.toString()}`);
  };

  return (
    <form
      role="search"
      aria-label="Buscar productos"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_12rem_10rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="productos-busqueda">Buscar</Label>
        <Input
          id="productos-busqueda"
          placeholder="Nombre o código"
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="productos-categoria">Categoría</Label>
        <Select
          value={valores.categoriaId || TODAS}
          onValueChange={(valor) => {
            const nuevos = { ...valores, categoriaId: valor === TODAS ? '' : valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="productos-categoria" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Todas</SelectItem>
            {categorias.map((categoria) => (
              <SelectItem key={categoria.id} value={categoria.id}>
                {categoria.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="productos-estado">Estado</Label>
        <Select
          value={valores.estado || 'activos'}
          onValueChange={(valor) => {
            const nuevos = { ...valores, estado: valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="productos-estado" className="w-full">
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

/** Desactivar (con confirmación) o reactivar un producto. */
export function EstadoProducto({ producto }: { producto: Producto }) {
  const [guardando, iniciar] = useTransition();
  const cambiar = (activo: boolean) => {
    iniciar(async () => {
      const respuesta = await cambiarActivoProducto(producto.id, { activo });
      if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
      else toast.error(respuesta.mensaje);
    });
  };

  if (!producto.activo) {
    return (
      <Button
        variant="outline"
        disabled={guardando}
        onClick={() => {
          cambiar(true);
        }}
      >
        {guardando ? 'Reactivando…' : 'Reactivar producto'}
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={guardando}>
          {guardando ? 'Desactivando…' : 'Desactivar producto'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            ¿Desactivar {producto.codigo} {producto.nombre}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            Ya no aparecerá en la lista de productos activos. Sus datos se conservan, y se puede
            reactivar cuando quieras.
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
