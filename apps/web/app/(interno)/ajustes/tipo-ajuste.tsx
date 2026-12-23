import { ETIQUETAS_TIPOS_AJUSTE, esEntrada, type TipoAjuste } from '@lotiva/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** Tipo de ajuste: las entradas en verde, las salidas en gris. */
export function TipoAjusteInsignia({ tipo }: { tipo: TipoAjuste }) {
  return (
    <Badge
      variant="outline"
      className={cn(esEntrada(tipo) ? 'border-exito/50 text-exito' : 'text-muted-foreground')}
    >
      {ETIQUETAS_TIPOS_AJUSTE[tipo]}
    </Badge>
  );
}
