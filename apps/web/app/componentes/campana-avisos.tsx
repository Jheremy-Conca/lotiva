import { respuestaAvisosSchema } from '@lotiva/shared';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { llamarApi } from '@/lib/api';

/**
 * Campana de la barra superior con cuántos avisos tiene la persona. Si la consulta falla,
 * se muestra sin número: los avisos siguen en su pantalla.
 */
export async function CampanaAvisos() {
  const { estado, cuerpo } = await llamarApi('/avisos');
  const total = estado === 200 ? respuestaAvisosSchema.parse(cuerpo).total : 0;
  const etiqueta =
    total === 0 ? 'Avisos: ninguno pendiente' : `Avisos: ${String(total)} pendientes`;
  return (
    <Button variant="ghost" size="icon" className="relative" asChild>
      <Link href="/avisos" aria-label={etiqueta} title={etiqueta} data-prueba="campana-avisos">
        <Bell />
        {total > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[0.7rem] leading-5 font-semibold text-white tabular-nums"
          >
            {total > 99 ? '99+' : total}
          </span>
        )}
      </Link>
    </Button>
  );
}
