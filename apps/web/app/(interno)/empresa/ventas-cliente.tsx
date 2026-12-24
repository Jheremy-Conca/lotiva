'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { cambioOpcionesVentasSchema, type OpcionesVentas } from '@lotiva/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { cambiarOpcionesVentas } from '../../acciones';
import { Aviso, Campo } from '../../componentes/ui';

type Entrada = z.input<typeof cambioOpcionesVentasSchema>;
type Salida = z.output<typeof cambioOpcionesVentasSchema>;

const valoresDe = (opciones: OpcionesVentas): Entrada => ({
  topeDescuento: opciones.topeDescuento,
  diasAvisoSolicitud: String(opciones.diasAvisoSolicitud),
  diasAvisoProforma: String(opciones.diasAvisoProforma),
});

/** Tope de descuento sin aprobación y días tras los que salen los avisos. */
export function FormularioVentas({ opciones }: { opciones: OpcionesVentas }) {
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(cambioOpcionesVentasSchema),
    defaultValues: valoresDe(opciones),
  });
  const { errors, isSubmitting, isDirty } = formulario.formState;

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = await cambiarOpcionesVentas(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset(valoresDe({ ...datos }));
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate aria-label="Opciones de ventas">
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid gap-x-4 sm:grid-cols-3">
        <Campo
          etiqueta="Tope de descuento sin aprobación (%)"
          inputMode="decimal"
          autoComplete="off"
          error={errors.topeDescuento?.message}
          {...formulario.register('topeDescuento')}
        />
        <Campo
          etiqueta="Aviso de cliente sin atender (días)"
          inputMode="numeric"
          autoComplete="off"
          error={errors.diasAvisoSolicitud?.message}
          {...formulario.register('diasAvisoSolicitud')}
        />
        <Campo
          etiqueta="Aviso de proforma sin respuesta (días)"
          inputMode="numeric"
          autoComplete="off"
          error={errors.diasAvisoProforma?.message}
          {...formulario.register('diasAvisoProforma')}
        />
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Un descuento mayor que el tope necesita la aprobación del Encargado o el Administrador antes
        de emitir la proforma.
      </p>
      <Button type="submit" disabled={isSubmitting || !isDirty}>
        {isSubmitting ? 'Guardando…' : 'Guardar opciones de ventas'}
      </Button>
    </form>
  );
}
