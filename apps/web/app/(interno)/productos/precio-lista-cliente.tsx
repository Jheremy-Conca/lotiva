'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ETIQUETAS_MONEDAS, MONEDAS, cambioPrecioListaSchema, type Producto } from '@lotiva/shared';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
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
import { cambiarPrecioLista } from '../../acciones';
import { Aviso, Campo } from '../../componentes/ui';

type Entrada = z.input<typeof cambioPrecioListaSchema>;
type Salida = z.output<typeof cambioPrecioListaSchema>;

const valoresDe = (producto: Producto): Entrada => ({
  precio: producto.precioLista?.precio ?? '',
  moneda: producto.precioLista?.moneda ?? 'PEN',
});

/** Poner, cambiar o quitar (dejando el precio vacío) el precio de lista. */
export function FormularioPrecioLista({ producto }: { producto: Producto }) {
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(cambioPrecioListaSchema),
    defaultValues: valoresDe(producto),
  });
  const { errors, isSubmitting, isDirty } = formulario.formState;

  // Si el precio guardado cambia (por ejemplo, al cambiar la unidad base), se muestra el
  // nuevo, salvo que la persona ya esté escribiendo otro.
  const guardado = JSON.stringify(producto.precioLista);
  useEffect(() => {
    if (!formulario.formState.isDirty) formulario.reset(valoresDe(producto));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia el precio guardado
  }, [guardado]);

  const guardar = formulario.handleSubmit(async () => {
    setError(null);
    // Se envía lo escrito; la acción y la API lo validan otra vez.
    const respuesta = await cambiarPrecioLista(producto.id, formulario.getValues());
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset(formulario.getValues());
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid gap-x-4 sm:grid-cols-[12rem_1fr]">
        <div className="mb-4 grid gap-2">
          <Label htmlFor="precio-lista-moneda">Moneda</Label>
          <Controller
            control={formulario.control}
            name="moneda"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="precio-lista-moneda" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONEDAS.map((moneda) => (
                    <SelectItem key={moneda} value={moneda}>
                      {ETIQUETAS_MONEDAS[moneda]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <Campo
          etiqueta={`Precio por ${producto.unidadBase}, sin IGV (vacío = sin precio)`}
          inputMode="decimal"
          autoComplete="off"
          error={errors.precio?.message}
          {...formulario.register('precio')}
        />
      </div>
      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? 'Guardando…' : 'Guardar precio'}
      </Button>
    </form>
  );
}
