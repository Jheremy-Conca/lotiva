import { ETIQUETAS_ESTADOS_PEDIDO, type EstadoPedido } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const ESTILOS: Record<EstadoPedido, string> = {
  por_aprobar: 'border-primary/50 text-primary',
  aprobado: 'border-exito/50 text-exito',
  despachado: 'border-exito bg-exito/10 text-exito',
  anulado: 'text-muted-foreground line-through',
};

export function EstadoPedidoInsignia({ estado }: { estado: EstadoPedido }) {
  return (
    <Badge variant="outline" className={cn(ESTILOS[estado])}>
      {ETIQUETAS_ESTADOS_PEDIDO[estado]}
    </Badge>
  );
}
