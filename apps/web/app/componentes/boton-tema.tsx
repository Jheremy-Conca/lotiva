'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';

const sinCambios = () => () => undefined;

/** Cambia entre modo claro y oscuro. */
export function BotonTema() {
  const { resolvedTheme, setTheme } = useTheme();
  // El servidor no sabe qué modo eligió la persona: el texto se ajusta al cargar en el
  // navegador. Si no, quedaría el del servidor ("modo oscuro") aunque ya esté oscuro.
  const enNavegador = useSyncExternalStore(
    sinCambios,
    () => true,
    () => false,
  );
  const oscuro = enNavegador && resolvedTheme === 'dark';
  const texto = oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={texto}
      title={texto}
      onClick={() => {
        setTheme(oscuro ? 'light' : 'dark');
      }}
    >
      {/* Los dos íconos se dibujan y CSS muestra uno: así no cambia el HTML al hidratar. */}
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
    </Button>
  );
}
