import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NOMBRE_SISTEMA } from '@lotiva/shared';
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
        <ProveedorTema>{children}</ProveedorTema>
      </body>
    </html>
  );
}
