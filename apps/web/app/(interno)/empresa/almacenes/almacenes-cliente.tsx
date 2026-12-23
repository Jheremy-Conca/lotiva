'use client';

import { datosAlmacenSchema, type Almacen } from '@lotiva/shared';
import { Plus } from 'lucide-react';
import { useId, useState, useTransition } from 'react';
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
  cambiarActivoAlmacen,
  crearAlmacen,
  editarAlmacen,
  type EstadoAccion,
} from '../../../acciones';

type Datos = { nombre: string; direccion: string };
/** Lo único que se usa del evento al enviar un formulario. */
type Envio = { preventDefault: () => void };

/** Valida aquí (la API valida otra vez) y devuelve el primer error, si hay. */
function errorDeDatos(datos: Datos): string | null {
  const validacion = datosAlmacenSchema.safeParse(datos);
  return validacion.success ? null : (validacion.error.issues[0]?.message ?? 'Datos no válidos');
}

function avisar(respuesta: EstadoAccion): boolean {
  if (respuesta.tipo === 'exito') toast.success(respuesta.mensaje);
  return respuesta.tipo === 'exito';
}

/** Nombre y dirección, en una línea. */
function CamposAlmacen({
  datos,
  cambiar,
  error,
  enfocar = false,
}: {
  datos: Datos;
  cambiar: (datos: Datos) => void;
  error: string | null;
  enfocar?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid flex-1 gap-2 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-nombre`}>Nombre</Label>
        <Input
          id={`${id}-nombre`}
          autoComplete="off"
          autoFocus={enfocar}
          value={datos.nombre}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(evento) => {
            cambiar({ ...datos, nombre: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-direccion`}>Dirección (opcional)</Label>
        <Input
          id={`${id}-direccion`}
          autoComplete="off"
          value={datos.direccion}
          onChange={(evento) => {
            cambiar({ ...datos, direccion: evento.target.value });
          }}
        />
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
    </div>
  );
}

export function NuevoAlmacen() {
  const vacio = { nombre: '', direccion: '' };
  const [datos, setDatos] = useState<Datos>(vacio);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const enviar = (evento: Envio) => {
    evento.preventDefault();
    const problema = errorDeDatos(datos);
    setError(problema);
    if (problema) return;
    iniciar(async () => {
      const respuesta = await crearAlmacen(datos);
      if (avisar(respuesta)) setDatos(vacio);
      else setError(respuesta.mensaje);
    });
  };

  return (
    <form
      onSubmit={enviar}
      noValidate
      aria-label="Nuevo almacén"
      className="mb-6 flex flex-wrap items-start gap-3"
    >
      <CamposAlmacen datos={datos} cambiar={setDatos} error={error} />
      <Button type="submit" className="sm:mt-[1.375rem]" disabled={guardando}>
        <Plus />
        {guardando ? 'Creando…' : 'Crear almacén'}
      </Button>
    </form>
  );
}

export function FilaAlmacen({ almacen, puedeEditar }: { almacen: Almacen; puedeEditar: boolean }) {
  const original = { nombre: almacen.nombre, direccion: almacen.direccion ?? '' };
  const [editando, setEditando] = useState(false);
  const [datos, setDatos] = useState<Datos>(original);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  const guardar = (evento: Envio) => {
    evento.preventDefault();
    const problema = errorDeDatos(datos);
    setError(problema);
    if (problema) return;
    iniciar(async () => {
      const respuesta = await editarAlmacen(almacen.id, datos);
      if (!avisar(respuesta)) setError(respuesta.mensaje);
    });
  };

  const cambiarActivo = (activo: boolean) => {
    iniciar(async () => {
      const respuesta = await cambiarActivoAlmacen(almacen.id, { activo });
      if (!avisar(respuesta)) toast.error(respuesta.mensaje);
    });
  };

  return (
    <li aria-label={almacen.nombre} className="flex flex-wrap items-center gap-3 px-4 py-3">
      {editando ? (
        <form onSubmit={guardar} noValidate className="flex flex-1 flex-wrap items-start gap-3">
          <CamposAlmacen datos={datos} cambiar={setDatos} error={error} enfocar />
          <div className="flex gap-2 sm:mt-[1.375rem]">
            <Button type="submit" size="sm" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditando(false);
                setDatos(original);
                setError(null);
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium">{almacen.nombre}</span>
          <span className="text-sm text-muted-foreground">
            {almacen.direccion ?? 'Sin dirección'}
          </span>
          {!almacen.activo && (
            <Badge variant="outline" className="text-muted-foreground">
              Desactivado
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
            Editar
          </Button>
          {almacen.activo ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button size="sm" variant="outline" disabled={guardando}>
                  Desactivar
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Desactivar el almacén {almacen.nombre}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Ya no se podrá elegir para nuevos movimientos. Sus datos se conservan, y se
                    puede reactivar cuando quieras.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      cambiarActivo(false);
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
                cambiarActivo(true);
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
