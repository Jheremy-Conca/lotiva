'use client';

import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';

/**
 * Tema claro u oscuro. Se guarda en el navegador y, si la persona no eligió,
 * se usa el del sistema. next-themes evita el parpadeo al cargar.
 */
export function ProveedorTema({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </ThemeProvider>
  );
}
