import { Skeleton } from '@/components/ui/skeleton';

/** Mientras carga una pantalla interna: el menú queda y el contenido muestra bloques grises. */
export default function CargandoInterno() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
