'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { Button } from '@/components/ui/button';

/** Cambia entre modo claro y oscuro. */
export function BotonTema() {
  const { resolvedTheme, setTheme } = useTheme();
  const oscuro = resolvedTheme === 'dark';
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
