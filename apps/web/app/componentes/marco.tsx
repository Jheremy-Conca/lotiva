import { NOMBRE_SISTEMA, type RespuestaSesion } from '@lotiva/shared';
import { Lock } from 'lucide-react';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { cerrarSesion } from '../acciones';
import { BotonTema } from './boton-tema';
import { MenuLateral } from './menu-lateral';
import { SelectorEmpresa } from './selector-empresa';
import { Aviso } from './ui';

/** Estructura de las pantallas internas: menú lateral, barra superior y contenido. */
export async function Marco({
  sesion,
  children,
}: {
  sesion: RespuestaSesion;
  children: ReactNode;
}) {
  // El menú recuerda si quedó abierto o cerrado en computadora.
  const menuAbierto = (await cookies()).get('sidebar_state')?.value !== 'false';
  return (
    <SidebarProvider defaultOpen={menuAbierto}>
      <MenuLateral sesion={sesion} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <SidebarTrigger aria-label="Abrir o cerrar el menú" />
          <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
          <span className="font-semibold text-primary">{NOMBRE_SISTEMA}</span>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {sesion.empresas.length > 1 && (
              <SelectorEmpresa
                empresas={sesion.empresas}
                activaId={sesion.empresaActiva?.id ?? null}
              />
            )}
            <BotonTema />
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl space-y-4 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

/** Título de la pantalla, con una explicación corta y, si hace falta, botones a la derecha. */
export function Encabezado({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{titulo}</h1>
        {descripcion && <p className="text-sm text-muted-foreground">{descripcion}</p>}
      </div>
      {children}
    </div>
  );
}

export function Seccion({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          <h2>{titulo}</h2>
        </CardTitle>
        {descripcion && <CardDescription>{descripcion}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Pantalla para quien no tiene el permiso. La API igual lo bloquea. */
export function SinPermiso() {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
      <Lock className="size-8 text-muted-foreground" aria-hidden />
      <h1 className="text-lg font-semibold">No tienes permiso para ver esto</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        Tu rol no permite ver esta pantalla. Si la necesitas, pídeselo a un administrador.
      </p>
    </div>
  );
}

/** Lista o resultado sin elementos: qué pasa y, si hay, qué hacer. */
export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed px-6 py-10 text-center">
      <p className="font-medium">{titulo}</p>
      {children && <div className="text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

/** Cuando no se pudo leer la sesión: no hay menú, solo el aviso y la salida. */
export function ErrorSesion({ mensaje }: { mensaje: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-4">
        <Aviso tipo="error">{mensaje}</Aviso>
        <form action={cerrarSesion} className="text-center">
          <Button type="submit" variant="outline">
            Salir
          </Button>
        </form>
      </div>
    </main>
  );
}
