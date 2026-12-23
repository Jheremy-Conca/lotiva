import type { ReactNode } from 'react';
import { obtenerSesion } from '@/lib/sesion';
import { ErrorSesion, Marco } from '../componentes/marco';

/** Pantallas con sesión: el menú y la barra superior se mantienen al navegar entre ellas. */
export default async function LayoutInterno({ children }: { children: ReactNode }) {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  return <Marco sesion={resultado.sesion}>{children}</Marco>;
}
