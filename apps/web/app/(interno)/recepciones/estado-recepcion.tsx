import { ETIQUETAS_ESTADOS_RECEPCION, type EstadoRecepcion } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ESTILOS: Record<EstadoRecepcion, string> = {
  registrada: 'border-exito/50 text-exito',
  anulada: 'text-muted-foreground line-through',
};

/** Estado de una recepción, con un color por estado. */
export function EstadoRecepcionInsignia({ estado }: { estado: EstadoRecepcion }) {
  return (
    <Badge variant="outline" className={cn(ESTILOS[estado])}>
      {ETIQUETAS_ESTADOS_RECEPCION[estado]}
    </Badge>
  );
}
