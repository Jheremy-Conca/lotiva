import { ETIQUETAS_ESTADOS_ORDEN_COMPRA, type EstadoOrdenCompra } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ESTILOS: Partial<Record<EstadoOrdenCompra, string>> = {
  borrador: 'text-muted-foreground',
  emitida: 'border-primary/50 text-primary',
  recibida_parcial: 'border-exito/50 text-exito',
  recibida: 'border-exito/50 text-exito',
  anulada: 'text-muted-foreground line-through',
};

/** Estado de una orden de compra, con un color por estado. */
export function EstadoOrdenInsignia({ estado }: { estado: EstadoOrdenCompra }) {
  return (
    <Badge variant="outline" className={cn(ESTILOS[estado])}>
      {ETIQUETAS_ESTADOS_ORDEN_COMPRA[estado]}
    </Badge>
  );
}
