'use client';

import { datosCategoriaSchema, type Categoria } from '@lotiva/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  cambiarActivaCategoria,
  crearCategoria,
  renombrarCategoria,
  type EstadoAccion,
} from '../../../acciones';

/** Valida el nombre aquí (la API valida otra vez) y devuelve el error, si hay. */
function errorDeNombre(nombre: string): string | null {
  const validacion = datosCategoriaSchema.safeParse({ nombre });
  return validacion.success ? null : (validacion.error.issues[0]?.message ?? 'Nombre no válido');
}

/** Lo único que se usa del evento al enviar un formulario. */
type Envio = { preventDefault: () => void };

function avisar(respuesta: EstadoAccion): boolean {
  if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
  return respuesta.tipo === 'exito';
}

export function NuevaCategoria() {
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const enviar = (evento: Envio) => {
    evento.preventDefault();
    const problema = errorDeNombre(nombre);
    setError(problema);
    if (problema) return;
    iniciar(async () => {
      const respuesta = await crearCategoria({ nombre });
      if (avisar(respuesta)) setNombre('');
      else setError(respuesta.mensaje);
    });
  };

  return (
    <form onSubmit={enviar} noValidate className="mb-6 grid gap-2">
      <Label htmlFor="categoria-nueva">Nueva categoría</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="categoria-nueva"
          className="max-w-sm"
          autoComplete="off"
          value={nombre}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'categoria-nueva-error' : undefined}
          onChange={(evento) => {
            setNombre(evento.target.value);
          }}
        />
        <Button type="submit" disabled={guardando}>
          <Plus />
          {guardando ? 'Creando…' : 'Crear categoría'}
        </Button>
      </div>
      {error && (
        <p id="categoria-nueva-error" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

export function FilaCategoria({
  categoria,
  puedeEditar,
}: {
  categoria: Categoria;
  puedeEditar: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(categoria.nombre);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const idCampo = `categoria-${categoria.id}`;

  const renombrar = (evento: Envio) => {
    evento.preventDefault();
    const problema = errorDeNombre(nombre);
    setError(problema);
    if (problema) return;
    iniciar(async () => {
      const respuesta = await renombrarCategoria(categoria.id, { nombre });
      if (!avisar(respuesta)) setError(respuesta.mensaje);
    });
  };

  const cambiarActiva = (activa: boolean) => {
    iniciar(async () => {
      const respuesta = await cambiarActivaCategoria(categoria.id, { activa });
      if (!avisar(respuesta)) toast.error(respuesta.mensaje);
    });
  };

  const productos = `${String(categoria.productos)} ${categoria.productos === 1 ? 'producto activo' : 'productos activos'}`;

  return (
    <li aria-label={categoria.nombre} className="flex flex-wrap items-center gap-3 px-4 py-3">
      {editando ? (
        <form onSubmit={renombrar} noValidate className="grid flex-1 gap-1">
          <Label htmlFor={idCampo} className="sr-only">
            Nombre de la categoría
          </Label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={idCampo}
              className="max-w-sm"
              autoComplete="off"
              autoFocus
              value={nombre}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${idCampo}-error` : undefined}
              onChange={(evento) => {
                setNombre(evento.target.value);
              }}
            />
            <Button type="submit" size="sm" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditando(false);
                setNombre(categoria.nombre);
                setError(null);
              }}
            >
              Cancelar
            </Button>
          </div>
          {error && (
            <p id={`${idCampo}-error`} className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <Link
            className="font-medium hover:underline"
            href={`/productos?categoriaId=${categoria.id}`}
          >
            {categoria.nombre}
          </Link>
          <span className="text-sm text-muted-foreground">{productos}</span>
          {!categoria.activa && (
            <Badge variant="outline" className="text-muted-foreground">
              Desactivada
            </Badge>
          )}
        </div>
      )}
      {puedeEditar && !editando && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditando(true);
            }}
          >
            Renombrar
          </Button>
          {categoria.activa ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="outline" disabled={guardando}>
                  Desactivar
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Desactivar la categoría {categoria.nombre}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Ya no se podrá asignar a productos. Los {productos} la conservan, y se puede
                    reactivar cuando quieras.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      cambiarActiva(false);
                    }}
                  >
                    Sí, desactivar
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={guardando}
              onClick={() => {
                cambiarActiva(true);
              }}
            >
              Reactivar
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
