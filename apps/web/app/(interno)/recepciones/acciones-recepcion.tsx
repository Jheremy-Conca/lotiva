'use client';

import type { Recepcion } from '@lotiva/shared';
import { Ban } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { anularRecepcion } from '../../acciones';
import { DialogoMotivo } from '../proformas/acciones-proforma';

/** Anular, con motivo y confirmación. */
export function AnularRecepcion({ recepcion }: { recepcion: Recepcion }) {
  const [ocupado, iniciar] = useTransition();
  return (
    <DialogoMotivo
      boton={
        <>
          <Ban />
          Anular
        </>
      }
      titulo={`¿Anular la recepción ${recepcion.numero}?`}
      descripcion={`Se retira del stock de ${recepcion.almacen.nombre} lo que ingresó, y la orden ${recepcion.orden.numero} vuelve a tenerlo por recibir. No se deshace. Si parte del lote ya salió, no se puede anular.`}
      confirmar="Sí, anular"
      destructivo
      ocupado={ocupado}
      alConfirmar={(motivo, cerrar) => {
        iniciar(async () => {
          const respuesta = await anularRecepcion(recepcion.id, { motivo });
          if (respuesta.tipo === 'exito') {
            toast.success(respuesta.mensaje);
            cerrar();
          } else {
            toast.error(respuesta.mensaje);
          }
        });
      }}
    />
  );
}
