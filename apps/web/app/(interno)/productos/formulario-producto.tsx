'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_UNIDADES,
  MAXIMO_PRESENTACIONES,
  UNIDADES,
  cantidadSchema,
  compatibles,
  convertir,
  datosProductoSchema,
  formatearCantidad,
  unidadesCompatibles,
  type Producto,
  type Unidad,
} from '@lotiva/shared';
import { Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { crearProducto, editarProducto } from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';

type Entrada = z.input<typeof datosProductoSchema>;
type Salida = z.output<typeof datosProductoSchema>;
type Opcion = { id: string; nombre: string };

type CampoPresentacion = 'nombre' | 'cantidad' | 'unidad';

/** Nombre del campo de una presentación en el formulario, por ejemplo "presentaciones.0.nombre". */
function campoPresentacion<C extends CampoPresentacion>(i: number, campo: C) {
  return `presentaciones.${String(i)}.${campo}` as `presentaciones.${number}.${C}`;
}

// La lista de opciones no admite un valor vacío.
const SIN_CATEGORIA = 'sin-categoria';

function valoresIniciales(producto: Producto | undefined): Entrada {
  return {
    nombre: producto?.nombre ?? '',
    categoriaId: producto?.categoria?.id ?? '',
    unidadBase: producto?.unidadBase ?? ('' as Unidad),
    presentaciones: (producto?.presentaciones ?? []).map((p) => ({
      nombre: p.nombre,
      cantidad: p.cantidad,
      unidad: p.unidad,
    })),
  };
}

/** "= 0.07 kg" bajo una presentación, si la cantidad y la unidad ya son válidas. */
function equivalencia(cantidad: string, unidad: Unidad, base: Unidad | ''): string | null {
  if (!base || unidad === base || !compatibles(unidad, base)) return null;
  const valida = cantidadSchema.safeParse(cantidad);
  if (!valida.success) return null;
  return `= ${formatearCantidad(convertir(valida.data, unidad, base))} ${base}`;
}

/** Crear o editar un producto. Valida aquí; la API valida otra vez y pone el código. */
export function FormularioProducto({
  producto,
  categorias,
}: {
  producto?: Producto;
  categorias: Opcion[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(datosProductoSchema),
    defaultValues: valoresIniciales(producto),
  });
  const presentaciones = useFieldArray({ control: formulario.control, name: 'presentaciones' });
  const { errors, isSubmitting, isDirty } = formulario.formState;
  const base = useWatch({ control: formulario.control, name: 'unidadBase' }) as Unidad | '';
  const actuales = useWatch({ control: formulario.control, name: 'presentaciones' }) ?? [];

  // Una categoría asignada que ya está desactivada se sigue mostrando.
  const opcionesCategoria =
    producto?.categoria && !categorias.some((c) => c.id === producto.categoria?.id)
      ? [...categorias, producto.categoria]
      : categorias;
  const unidadesPresentacion = base ? unidadesCompatibles(base) : [...UNIDADES];

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = producto
      ? await editarProducto(producto.id, datos)
      : await crearProducto(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    if (producto) formulario.reset(formulario.getValues());
    else if (respuesta.productoId) router.push(`/productos/${respuesta.productoId}`);
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate className="grid gap-6">
      <Seccion
        titulo="Datos del producto"
        {...(producto
          ? {}
          : { descripcion: 'El código (P-00001, P-00002…) lo pone el sistema al guardar.' })}
      >
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Campo
          etiqueta="Nombre"
          autoComplete="off"
          error={errors.nombre?.message}
          {...formulario.register('nombre')}
        />
        <div className="grid items-start gap-x-4 sm:grid-cols-2">
          <div className="mb-4 grid gap-2">
            <Label htmlFor="producto-categoria">Categoría</Label>
            <Controller
              control={formulario.control}
              name="categoriaId"
              render={({ field }) => (
                <Select
                  value={field.value || SIN_CATEGORIA}
                  onValueChange={(valor) => {
                    field.onChange(valor === SIN_CATEGORIA ? '' : valor);
                  }}
                >
                  <SelectTrigger id="producto-categoria" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={SIN_CATEGORIA}>Sin categoría</SelectItem>
                    {opcionesCategoria.map((categoria) => (
                      <SelectItem key={categoria.id} value={categoria.id}>
                        {categoria.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="mb-4 grid gap-2">
            <Label htmlFor="producto-unidad-base">Unidad base</Label>
            <Controller
              control={formulario.control}
              name="unidadBase"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="producto-unidad-base"
                    className="w-full"
                    aria-invalid={errors.unidadBase ? true : undefined}
                    aria-describedby={errors.unidadBase ? 'producto-unidad-base-error' : undefined}
                  >
                    <SelectValue placeholder="Elige una unidad" />
                  </SelectTrigger>
                  <SelectContent>
                    {UNIDADES.map((unidad) => (
                      <SelectItem key={unidad} value={unidad}>
                        {ETIQUETAS_UNIDADES[unidad]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.unidadBase ? (
              <p id="producto-unidad-base-error" className="text-sm text-destructive">
                {errors.unidadBase.message}
              </p>
            ) : producto?.precioLista && base && base !== producto.unidadBase ? (
              <p className="text-sm text-destructive">
                El precio de lista es por {producto.unidadBase}: al guardar con otra unidad, se
                quitará.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Se puede vender cualquier cantidad en unidades del mismo tipo: g y kg, o ml y L.
              </p>
            )}
          </div>
        </div>
      </Seccion>

      <Seccion
        titulo="Presentaciones"
        descripcion="Envases fijos, como un balde de 20 kg. Son opcionales."
      >
        {presentaciones.fields.length === 0 && (
          <p className="mb-4 text-sm text-muted-foreground">Sin presentaciones fijas.</p>
        )}
        <ul className="grid gap-4">
          {presentaciones.fields.map((campo, i) => {
            const errorFila = errors.presentaciones?.[i];
            const fila = actuales[i];
            const texto = fila ? equivalencia(fila.cantidad, fila.unidad, base) : null;
            return (
              <li
                key={campo.id}
                aria-label={`Presentación ${String(i + 1)}`}
                className="grid items-start gap-x-3 rounded-lg border p-3 pb-0 sm:grid-cols-[1fr_8rem_10rem_auto]"
              >
                <Campo
                  etiqueta="Nombre"
                  placeholder="Ej.: Balde 20 kg"
                  autoComplete="off"
                  error={errorFila?.nombre?.message}
                  {...formulario.register(campoPresentacion(i, 'nombre'))}
                />
                <Campo
                  etiqueta="Cantidad"
                  inputMode="decimal"
                  autoComplete="off"
                  error={errorFila?.cantidad?.message}
                  {...formulario.register(campoPresentacion(i, 'cantidad'))}
                />
                <div className="mb-4 grid gap-2">
                  <Label htmlFor={`presentacion-${String(i)}-unidad`}>Unidad</Label>
                  <Controller
                    control={formulario.control}
                    name={campoPresentacion(i, 'unidad')}
                    render={({ field }) => (
                      <Select value={field.value ?? ''} onValueChange={field.onChange}>
                        <SelectTrigger
                          id={`presentacion-${String(i)}-unidad`}
                          className="w-full"
                          aria-invalid={errorFila?.unidad ? true : undefined}
                          aria-describedby={
                            errorFila?.unidad ? `presentacion-${String(i)}-unidad-error` : undefined
                          }
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(!field.value || unidadesPresentacion.includes(field.value)
                            ? unidadesPresentacion
                            : [...unidadesPresentacion, field.value]
                          ).map((unidad) => (
                            <SelectItem key={unidad} value={unidad}>
                              {unidad}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                  {errorFila?.unidad ? (
                    <p
                      id={`presentacion-${String(i)}-unidad-error`}
                      className="text-sm text-destructive"
                    >
                      {errorFila.unidad.message}
                    </p>
                  ) : (
                    texto && <p className="text-sm text-muted-foreground tabular-nums">{texto}</p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mb-4 sm:mt-[1.375rem]"
                  aria-label={`Quitar presentación ${String(i + 1)}`}
                  onClick={() => {
                    presentaciones.remove(i);
                  }}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
        {errors.presentaciones?.message && (
          <p className="mt-2 text-sm text-destructive">{errors.presentaciones.message}</p>
        )}
        {presentaciones.fields.length < MAXIMO_PRESENTACIONES && (
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            disabled={!base}
            onClick={() => {
              if (base) presentaciones.append({ nombre: '', cantidad: '', unidad: base });
            }}
          >
            <Plus />
            Agregar presentación
          </Button>
        )}
        {!base && (
          <p className="mt-2 text-sm text-muted-foreground">
            Elige primero la unidad base del producto.
          </p>
        )}
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={isSubmitting || (producto !== undefined && !isDirty)}>
          {isSubmitting ? 'Guardando…' : producto ? 'Guardar cambios' : 'Registrar producto'}
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href="/productos">{producto ? 'Volver a productos' : 'Cancelar'}</Link>
        </Button>
      </div>
    </form>
  );
}
