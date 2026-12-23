import { Skeleton } from '@/components/ui/skeleton';

/** Mientras carga una pantalla: bloques grises con la forma del contenido. */
export default function Cargando() {
  return (
    <main
      className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6"
      aria-busy="true"
      aria-label="Cargando"
    >
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-64 w-full" />
    </main>
  );
}
