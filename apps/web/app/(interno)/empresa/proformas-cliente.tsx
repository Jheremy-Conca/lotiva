'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  LARGO_TEXTO_ENCABEZADO,
  LARGO_TEXTO_PIE,
  MAXIMO_CONDICIONES_PAGO,
  cambioConfiguracionProformasSchema,
  numeroProforma,
  type ConfiguracionProformas,
} from '@lotiva/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { guardarConfiguracionProformas } from '../../acciones';
import { Aviso, Campo } from '../../componentes/ui';

// Las condiciones de pago se escriben una por línea; las líneas vacías se ignoran.
const formularioSchema = cambioConfiguracionProformasSchema.extend({
  condicionesPago: z
    .string()
    .transform((texto) =>
      texto
        .split('\n')
        .map((linea) => linea.trim())
        .filter(Boolean),
    )
    .pipe(cambioConfiguracionProformasSchema.shape.condicionesPago),
});

type Entrada = z.input<typeof formularioSchema>;
type Salida = z.output<typeof formularioSchema>;

const valoresDe = (configuracion: ConfiguracionProformas): Entrada => ({
  serie: configuracion.serie,
  siguienteNumero: String(configuracion.siguienteNumero),
  tasaIgv: configuracion.tasaIgv,
  diasVigencia: String(configuracion.diasVigencia),
  condicionesPago: configuracion.condicionesPago.join('\n'),
  textoEncabezado: configuracion.textoEncabezado ?? '',
  textoPie: configuracion.textoPie ?? '',
});

export function FormularioProformas({ configuracion }: { configuracion: ConfiguracionProformas }) {
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Entrada, unknown, Salida>({
    resolver: zodResolver(formularioSchema),
    defaultValues: valoresDe(configuracion),
  });
  const { errors, isSubmitting, isDirty } = formulario.formState;

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = await guardarConfiguracionProformas(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset(valoresDe(datos));
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Campo
          etiqueta="Serie (4 letras o números)"
          maxLength={4}
          autoCapitalize="characters"
          error={errors.serie?.message}
          {...formulario.register('serie')}
        />
        <Campo
          etiqueta="Siguiente número"
          inputMode="numeric"
          error={errors.siguienteNumero?.message}
          {...formulario.register('siguienteNumero')}
        />
        <Campo
          etiqueta="IGV (%) — confirmar con el contador"
          inputMode="decimal"
          error={errors.tasaIgv?.message}
          {...formulario.register('tasaIgv')}
        />
        <Campo
          etiqueta="Días de vigencia (0 = vence el mismo día)"
          inputMode="numeric"
          error={errors.diasVigencia?.message}
          {...formulario.register('diasVigencia')}
        />
      </div>
      <div className="mb-4 grid gap-2">
        <Label htmlFor="condicionesPago">
          Condiciones de pago (una por línea, hasta {MAXIMO_CONDICIONES_PAGO})
        </Label>
        <Textarea
          id="condicionesPago"
          rows={4}
          placeholder={'Contado\nCrédito 30 días'}
          aria-invalid={errors.condicionesPago ? true : undefined}
          {...formulario.register('condicionesPago')}
        />
        {errors.condicionesPago && (
          <p className="text-sm text-destructive">{errors.condicionesPago.message}</p>
        )}
      </div>
      <div className="mb-4 grid gap-2">
        <Label htmlFor="textoEncabezado">Texto del encabezado del PDF (opcional)</Label>
        <Textarea
          id="textoEncabezado"
          rows={2}
          maxLength={LARGO_TEXTO_ENCABEZADO}
          placeholder="A qué se dedica la empresa. Va debajo de su nombre."
          aria-invalid={errors.textoEncabezado ? true : undefined}
          {...formulario.register('textoEncabezado')}
        />
        {errors.textoEncabezado && (
          <p className="text-sm text-destructive">{errors.textoEncabezado.message}</p>
        )}
      </div>
      <div className="mb-4 grid gap-2">
        <Label htmlFor="textoPie">Texto al pie del PDF (opcional)</Label>
        <Textarea
          id="textoPie"
          rows={4}
          maxLength={LARGO_TEXTO_PIE}
          placeholder="Cuentas bancarias, observaciones o condiciones de venta."
          aria-invalid={errors.textoPie ? true : undefined}
          {...formulario.register('textoPie')}
        />
        {errors.textoPie && <p className="text-sm text-destructive">{errors.textoPie.message}</p>}
      </div>
      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? 'Guardando…' : 'Guardar configuración'}
      </Button>
    </form>
  );
}

/** Ejemplo del número que tendrá la próxima proforma. */
export function ProximoNumero({ configuracion }: { configuracion: ConfiguracionProformas }) {
  return (
    <p className="mb-4 text-sm text-muted-foreground">
      La próxima proforma será la{' '}
      <span className="font-medium text-foreground">
        {numeroProforma(configuracion.serie, configuracion.siguienteNumero)}
      </span>
      .
    </p>
  );
}
