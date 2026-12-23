import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Total, página actual y enlaces Anterior / Siguiente. La paginación la hace la API. */
export function Paginacion({
  total,
  pagina,
  porPagina,
  unidad,
  enlace,
}: {
  total: number;
  pagina: number;
  porPagina: number;
  /** Singular y plural, por ejemplo ['usuario', 'usuarios']. */
  unidad: [string, string];
  enlace: (pagina: number) => string;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  return (
    <nav
      className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm"
      aria-label="Páginas"
    >
      <span className="text-muted-foreground">
        {total} {total === 1 ? unidad[0] : unidad[1]} · página {pagina} de {paginas}
      </span>
      <span className="flex gap-2">
        {pagina > 1 && (
          <Button asChild variant="outline" size="sm">
            <Link href={enlace(pagina - 1)}>
              <ChevronLeft />
              Anterior
            </Link>
          </Button>
        )}
        {pagina < paginas && (
          <Button asChild variant="outline" size="sm">
            <Link href={enlace(pagina + 1)}>
              Siguiente
              <ChevronRight />
            </Link>
          </Button>
        )}
      </span>
    </nav>
  );
}
