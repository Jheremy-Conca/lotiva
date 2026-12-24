'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cambiarOpcionesInventario } from '../../acciones';

/** Opción de la empresa: todo ingreso de stock (compras y ajustes) pide vencimiento. */
export function OpcionVencimiento({ obligatorio }: { obligatorio: boolean }) {
  const [marcado, setMarcado] = useState(obligatorio);
  const [ocupado, iniciar] = useTransition();
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id="vencimiento-obligatorio"
        checked={marcado}
        disabled={ocupado}
        onCheckedChange={(valor) => {
          const nuevo = valor === true;
          iniciar(async () => {
            const respuesta = await cambiarOpcionesInventario({ vencimientoObligatorio: nuevo });
            if (respuesta.tipo === 'exito') {
              setMarcado(nuevo);
              toast.success(respuesta.mensaje);
            } else {
              toast.error(respuesta.mensaje);
            }
          });
        }}
      />
      <div className="space-y-1">
        <Label htmlFor="vencimiento-obligatorio">Lote y vencimiento obligatorios</Label>
        <p className="text-sm text-muted-foreground">
          Toda recepción de compra, inventario inicial y ajuste de entrada pide la fecha de
          vencimiento del lote.
        </p>
      </div>
    </div>
  );
}
