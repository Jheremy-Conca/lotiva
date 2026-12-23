'use client';

import type { Proveedor } from '@lotiva/shared';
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
import { cambiarActivoProveedor } from '../../acciones';

const ESTADOS = [
  { valor: 'activos', texto: 'Activos' },
  { valor: 'desactivados', texto: 'Desactivados' },
  { valor: 'todos', texto: 'Todos' },
] as const;

export interface FiltrosProveedores {
  busqueda: string;
  estado: string;
}

/** Búsqueda y filtro de estado. La búsqueda la hace la API. */
export function FiltrosProveedores({ filtros }: { filtros: FiltrosProveedores }) {
  const router = useRouter();
  const [valores, setValores] = useState(filtros);

  const ir = (nuevos: FiltrosProveedores) => {
    const parametros = new URLSearchParams();
    if (nuevos.busqueda.trim()) parametros.set('busqueda', nuevos.busqueda.trim());
    if (nuevos.estado && nuevos.estado !== 'activos') parametros.set('estado', nuevos.estado);
    router.push(`/proveedores?${parametros.toString()}`);
  };

  return (
    <form
      role="search"
      aria-label="Buscar proveedores"
      className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_10rem_auto]"
      onSubmit={(evento) => {
        evento.preventDefault();
        ir(valores);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="proveedores-busqueda">Buscar</Label>
        <Input
          id="proveedores-busqueda"
          placeholder="Razón social o documento"
          value={valores.busqueda}
          onChange={(evento) => {
            setValores({ ...valores, busqueda: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="proveedores-estado">Estado</Label>
        <Select
          value={valores.estado || 'activos'}
          onValueChange={(valor) => {
            const nuevos = { ...valores, estado: valor };
            setValores(nuevos);
            ir(nuevos);
          }}
        >
          <SelectTrigger id="proveedores-estado" className="w-full">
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

/** Desactivar (con confirmación) o reactivar un proveedor. */
export function EstadoProveedor({ proveedor }: { proveedor: Proveedor }) {
  const [guardando, iniciar] = useTransition();
  const cambiar = (activo: boolean) => {
    iniciar(async () => {
      const respuesta = await cambiarActivoProveedor(proveedor.id, { activo });
      if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
      else toast.error(respuesta.mensaje);
    });
  };

  if (!proveedor.activo) {
    return (
      <Button
        variant="outline"
        disabled={guardando}
        onClick={() => {
          cambiar(true);
        }}
      >
        {guardando ? 'Reactivando…' : 'Reactivar proveedor'}
      </Button>
    );
  }
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={guardando}>
          {guardando ? 'Desactivando…' : 'Desactivar proveedor'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Desactivar a {proveedor.nombre}?</AlertDialogTitle>
          <AlertDialogDescription>
            Ya no aparecerá en la lista de proveedores activos. Sus datos se conservan, y se puede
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
