import { ETIQUETAS_ESTADOS_PROFORMA, type EstadoProforma } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ESTILOS: Partial<Record<EstadoProforma, string>> = {
  borrador: 'text-muted-foreground',
  por_aprobar: 'border-amber-500/50 text-amber-700 dark:text-amber-400',
  aprobada: 'border-exito/50 text-exito',
  enviada: 'border-primary/50 text-primary',
  aceptada: 'border-exito/50 text-exito',
  rechazada: 'border-destructive/50 text-destructive',
  anulada: 'text-muted-foreground line-through',
};

/** Estado de una proforma, con un color por estado. */
export function EstadoProformaInsignia({ estado }: { estado: EstadoProforma }) {
  return (
    <Badge variant="outline" className={cn(ESTILOS[estado])}>
      {ETIQUETAS_ESTADOS_PROFORMA[estado]}
    </Badge>
  );
}
