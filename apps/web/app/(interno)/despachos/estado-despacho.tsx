import { ETIQUETAS_ESTADOS_DESPACHO, type EstadoDespacho } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ESTILOS: Record<EstadoDespacho, string> = {
  preparado: 'border-primary/50 text-primary',
  despachado: 'border-exito/50 text-exito',
  anulado: 'text-muted-foreground line-through',
};

export function EstadoDespachoInsignia({ estado }: { estado: EstadoDespacho }) {
  return (
    <Badge variant="outline" className={cn(ESTILOS[estado])}>
      {ETIQUETAS_ESTADOS_DESPACHO[estado]}
    </Badge>
  );
}
