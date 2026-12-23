'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_PERMISOS,
  PERMISOS,
  PERMISOS_SOLO_ADMINISTRADOR,
  cambioPermisosSchema,
  type Permiso,
  type RolConPermisos,
} from '@lotiva/shared';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { guardarPermisos } from '../../acciones';
import { Aviso } from '../../componentes/ui';

type Datos = z.input<typeof cambioPermisosSchema>;

function lista(permisos: Permiso[]): string {
  return permisos.map((permiso) => ETIQUETAS_PERMISOS[permiso]).join(', ');
}

export function FormularioPermisos({
  rol,
  puedeEditar,
}: {
  rol: RolConPermisos;
  puedeEditar: boolean;
}) {
  const editable = puedeEditar && rol.editable;
  const [error, setError] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const formulario = useForm<Datos, unknown, z.output<typeof cambioPermisosSchema>>({
    resolver: zodResolver(cambioPermisosSchema),
    defaultValues: { permisos: rol.permisos },
  });
  const marcados = useWatch({ control: formulario.control, name: 'permisos' });
  const agregados = PERMISOS.filter((p) => marcados.includes(p) && !rol.permisos.includes(p));
  const quitados = PERMISOS.filter((p) => !marcados.includes(p) && rol.permisos.includes(p));
  const hayCambios = agregados.length + quitados.length > 0;
  const { isSubmitting } = formulario.formState;

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = await guardarPermisos(rol.id, datos);
    if (respuesta.tipo === 'error') {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(`${respuesta.mensaje}: ${rol.nombre}`);
    formulario.reset({ permisos: datos.permisos });
  });

  return (
    <form
      onSubmit={(evento) => {
        // Primero se confirma; el guardado lo hace el botón de la ventana.
        evento.preventDefault();
        if (hayCambios) setConfirmando(true);
      }}
    >
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!rol.editable && (
        <p className="mb-3 text-sm text-muted-foreground">
          El Administrador siempre tiene todos los permisos.
        </p>
      )}
      <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Permisos de {rol.nombre}</legend>
        <Controller
          control={formulario.control}
          name="permisos"
          render={({ field }) => (
            <>
              {PERMISOS.map((permiso) => {
                // Lo bloquea la API; aquí solo se muestra la casilla deshabilitada.
                const soloAdministrador = PERMISOS_SOLO_ADMINISTRADOR.includes(permiso);
                const id = `${rol.id}-${permiso}`;
                return (
                  <div key={permiso} className="flex items-center gap-2">
                    <Checkbox
                      id={id}
                      checked={field.value.includes(permiso)}
                      disabled={!editable || soloAdministrador}
                      onCheckedChange={(marcado) => {
                        field.onChange(
                          marcado === true
                            ? [...field.value, permiso]
                            : field.value.filter((p) => p !== permiso),
                        );
                      }}
                    />
                    <Label htmlFor={id} className="font-normal">
                      {ETIQUETAS_PERMISOS[permiso]}
                      {soloAdministrador && rol.editable && (
                        <span className="text-xs text-muted-foreground">(solo Administrador)</span>
                      )}
                    </Label>
                  </div>
                );
              })}
            </>
          )}
        />
      </fieldset>
      {editable && (
        <div className="mt-4 flex items-center gap-2">
          <Button type="submit" disabled={!hayCambios || isSubmitting}>
            {isSubmitting ? 'Guardando…' : 'Guardar permisos'}
          </Button>
          {hayCambios && (
            <Button
              type="button"
              variant="ghost"
              disabled={isSubmitting}
              onClick={() => {
                formulario.reset();
              }}
            >
              Deshacer cambios
            </Button>
          )}
        </div>
      )}

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Guardar los permisos de {rol.nombre}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                {agregados.length > 0 && (
                  <p>
                    <strong className="text-foreground">Se agregan:</strong> {lista(agregados)}
                  </p>
                )}
                {quitados.length > 0 && (
                  <p>
                    <strong className="text-foreground">Se quitan:</strong> {lista(quitados)}
                  </p>
                )}
                <p>Rige desde la siguiente acción de cada persona con este rol.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void guardar();
              }}
            >
              Sí, guardar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
