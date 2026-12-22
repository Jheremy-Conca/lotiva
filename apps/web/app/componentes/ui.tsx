import type { ComponentProps, ReactNode } from 'react';

// Piezas sencillas de interfaz. En la tarea de pantallas se cambian por shadcn/ui.

export function PantallaCentrada({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <section className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-4 text-xl font-semibold">{titulo}</h1>
        {children}
      </section>
    </main>
  );
}

export function Campo({ etiqueta, ...props }: { etiqueta: string } & ComponentProps<'input'>) {
  return (
    <label className="mb-3 block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{etiqueta}</span>
      <input
        className="w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
        {...props}
      />
    </label>
  );
}

export function Boton({
  variante = 'principal',
  className = '',
  ...props
}: { variante?: 'principal' | 'secundario' } & ComponentProps<'button'>) {
  const estilos =
    variante === 'principal'
      ? 'bg-slate-900 text-white hover:bg-slate-700'
      : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  return (
    <button
      className={`rounded-md px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-60 ${estilos} ${className}`}
      {...props}
    />
  );
}

export function Aviso({ tipo, children }: { tipo: 'error' | 'exito'; children: ReactNode }) {
  const estilos =
    tipo === 'error'
      ? 'border-red-200 bg-red-50 text-red-800'
      : 'border-emerald-200 bg-emerald-50 text-emerald-800';
  return (
    <p
      role={tipo === 'error' ? 'alert' : 'status'}
      className={`mb-3 rounded-md border px-3 py-2 text-sm ${estilos}`}
    >
      {children}
    </p>
  );
}
