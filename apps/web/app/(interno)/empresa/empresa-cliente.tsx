'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { TIPOS_LOGO, cambioEmpresaSchema, type DatosEmpresa } from '@lotiva/shared';
import { Trash2, Upload } from 'lucide-react';
import { useRef, useState, useTransition, type SubmitEvent } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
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
import { guardarEmpresa, quitarLogo, subirLogo } from '../../acciones';
import { Aviso, Campo } from '../../componentes/ui';

type Datos = z.input<typeof cambioEmpresaSchema>;

export function FormularioEmpresa({ empresa }: { empresa: DatosEmpresa }) {
  const [error, setError] = useState<string | null>(null);
  const formulario = useForm<Datos, unknown, z.output<typeof cambioEmpresaSchema>>({
    resolver: zodResolver(cambioEmpresaSchema),
    defaultValues: {
      razonSocial: empresa.razonSocial,
      nombreComercial: empresa.nombreComercial ?? '',
      direccion: empresa.direccion ?? '',
    },
  });
  const { errors, isSubmitting, isDirty } = formulario.formState;

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = await guardarEmpresa(datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset({
      razonSocial: datos.razonSocial,
      nombreComercial: datos.nombreComercial ?? '',
      direccion: datos.direccion ?? '',
    });
  });

  return (
    <form onSubmit={(evento) => void guardar(evento)} noValidate>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Campo etiqueta="RUC (no se puede cambiar)" value={empresa.ruc} readOnly disabled />
        <Campo
          etiqueta="Razón social"
          error={errors.razonSocial?.message}
          {...formulario.register('razonSocial')}
        />
        <Campo
          etiqueta="Nombre comercial"
          error={errors.nombreComercial?.message}
          {...formulario.register('nombreComercial')}
        />
        <Campo
          etiqueta="Dirección"
          error={errors.direccion?.message}
          {...formulario.register('direccion')}
        />
      </div>
      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? 'Guardando…' : 'Guardar datos'}
      </Button>
    </form>
  );
}

export function FormularioLogo({ tieneLogo }: { tieneLogo: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [subiendo, iniciarSubida] = useTransition();
  const [quitando, iniciarQuitar] = useTransition();
  const archivo = useRef<HTMLInputElement>(null);

  const limpiar = () => {
    if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
    setVistaPrevia(null);
    if (archivo.current) archivo.current.value = '';
  };

  const subir = (evento: SubmitEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    setError(null);
    iniciarSubida(async () => {
      const respuesta = await subirLogo(datos);
      if (respuesta.tipo === 'error') {
        setError(respuesta.mensaje);
        return;
      }
      toast.success(respuesta.mensaje);
      limpiar();
    });
  };

  return (
    <div className="space-y-4">
      {error && <Aviso tipo="error">{error}</Aviso>}
      <form onSubmit={subir} className="flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor="logo">
            {tieneLogo ? 'Cambiar logo' : 'Subir logo'} (PNG, JPG o WebP, hasta 1 MB. Para el PDF
            usa PNG o JPG)
          </Label>
          <Input
            ref={archivo}
            id="logo"
            type="file"
            name="logo"
            accept={TIPOS_LOGO.join(',')}
            className="max-w-xs"
            onChange={(evento) => {
              const elegido = evento.currentTarget.files?.[0];
              if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
              setVistaPrevia(elegido ? URL.createObjectURL(elegido) : null);
              setError(null);
            }}
          />
        </div>
        {vistaPrevia && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={vistaPrevia}
            alt="Vista previa del logo"
            className="h-16 w-auto max-w-40 rounded-md border bg-white object-contain p-1"
          />
        )}
        <Button type="submit" disabled={!vistaPrevia || subiendo}>
          <Upload />
          {subiendo ? 'Subiendo…' : 'Guardar logo'}
        </Button>
      </form>

      {tieneLogo && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={quitando}>
              <Trash2 />
              {quitando ? 'Quitando…' : 'Quitar logo'}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>¿Quitar el logo?</AlertDialogTitle>
              <AlertDialogDescription>
                Se borra el archivo y la empresa queda sin logo. Para volver a tenerlo, tendrás que
                subirlo otra vez.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-white hover:bg-destructive/90"
                onClick={() => {
                  setError(null);
                  iniciarQuitar(async () => {
                    const respuesta = await quitarLogo();
                    if (respuesta.tipo === 'error') setError(respuesta.mensaje);
                    else toast.success(respuesta.mensaje);
                  });
                }}
              >
                Sí, quitar
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
