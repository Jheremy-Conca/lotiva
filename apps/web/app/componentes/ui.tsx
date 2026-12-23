import { CircleAlert, CircleCheck } from 'lucide-react';
import { NOMBRE_SISTEMA } from '@lotiva/shared';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

// Piezas propias armadas con los componentes de shadcn/ui.

/** Pantallas sin menú (iniciar sesión, contraseñas, errores): una tarjeta al centro. */
export function PantallaCentrada({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <p className="text-2xl font-semibold tracking-tight text-primary">{NOMBRE_SISTEMA}</p>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">
            <h1>{titulo}</h1>
          </CardTitle>
          {descripcion && <CardDescription>{descripcion}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </main>
  );
}

export function Campo({
  etiqueta,
  error,
  id,
  className,
  ...props
}: { etiqueta: string; error?: string | undefined } & ComponentProps<'input'>) {
  const generado = useId();
  const idCampo = id ?? generado;
  const idError = `${idCampo}-error`;
  return (
    <div className={cn('mb-4 grid gap-2', className)}>
      <Label htmlFor={idCampo}>{etiqueta}</Label>
      <Input
        id={idCampo}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? idError : undefined}
        {...props}
      />
      {error && (
        <p id={idError} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Botón con las dos variantes que usan las pantallas. */
export function Boton({
  variante = 'principal',
  ...props
}: { variante?: 'principal' | 'secundario' } & ComponentProps<'button'>) {
  return <Button variant={variante === 'principal' ? 'default' : 'outline'} {...props} />;
}

export function Aviso({ tipo, children }: { tipo: 'error' | 'exito'; children: ReactNode }) {
  return (
    <Alert
      variant={tipo === 'error' ? 'destructive' : 'default'}
      role={tipo === 'error' ? 'alert' : 'status'}
      className={cn('mb-4', tipo === 'exito' && 'border-exito/40 text-exito')}
    >
      {tipo === 'error' ? <CircleAlert /> : <CircleCheck />}
      <AlertDescription className={tipo === 'exito' ? 'text-exito' : undefined}>
        {children}
      </AlertDescription>
    </Alert>
  );
}

/** Bloque con título dentro de una pantalla. */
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
