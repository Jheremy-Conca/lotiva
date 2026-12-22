import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { NOMBRE_SISTEMA } from '@lotiva/shared';
import './globals.css';

export const metadata: Metadata = {
  title: NOMBRE_SISTEMA,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es-PE">
      <body className="min-h-screen bg-white text-slate-900 antialiased">{children}</body>
    </html>
  );
}
