import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NOMBRE_SISTEMA } from '@lotiva/shared';
import { Toaster } from '@/components/ui/sonner';
import { ProveedorTema } from './componentes/proveedor-tema';
import './globals.css';

export const metadata: Metadata = {
  title: NOMBRE_SISTEMA,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // next-themes agrega la clase del tema antes de que React cargue.
    <html lang="es-PE" suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ProveedorTema>
          {children}
          {/* Avisos breves ("Guardado", "Invitación enviada"…), debajo de la barra superior. */}
          <Toaster position="top-right" offset={{ top: 64 }} richColors closeButton />
        </ProveedorTema>
      </body>
    </html>
  );
}
