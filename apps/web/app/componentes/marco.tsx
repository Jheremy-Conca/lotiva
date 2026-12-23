import { NOMBRE_SISTEMA, type Permiso, type RespuestaSesion } from '@lotiva/shared';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cerrarSesion } from '../acciones';
import { Aviso, Boton } from './ui';

const ENLACES: { href: string; texto: string; permisos: Permiso[] }[] = [
  { href: '/', texto: 'Inicio', permisos: [] },
  { href: '/empresa', texto: 'Empresa', permisos: ['empresa.ver'] },
  { href: '/usuarios', texto: 'Usuarios', permisos: ['usuarios.ver', 'usuarios.invitar'] },
  { href: '/roles', texto: 'Roles', permisos: ['roles.ver'] },
  { href: '/auditoria', texto: 'Auditoría', permisos: ['auditoria.ver'] },
];

/** Encabezado con el menú (según permisos) y el botón para salir. */
export function Marco({ sesion, children }: { sesion?: RespuestaSesion; children: ReactNode }) {
  const enlaces = ENLACES.filter(
    (enlace) =>
      enlace.permisos.length === 0 || enlace.permisos.some((p) => sesion?.permisos.includes(p)),
  );
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <nav className="flex items-center gap-5 text-sm">
          <span className="text-base font-semibold">{NOMBRE_SISTEMA}</span>
          {sesion?.empresaActiva && (
            <span className="flex items-center gap-2 border-l border-slate-200 pl-4 font-medium">
              {sesion.empresaActiva.logoId && (
                // El logo pasa por la web, que lo pide a la API con la sesión.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/empresa/logo?v=${sesion.empresaActiva.logoId}`}
                  alt=""
                  className="h-7 w-auto max-w-24 object-contain"
                />
              )}
              {sesion.empresaActiva.nombreComercial ?? sesion.empresaActiva.razonSocial}
            </span>
          )}
          {sesion?.empresaActiva &&
            enlaces.map((enlace) => (
              <Link key={enlace.href} href={enlace.href} className="text-slate-700 hover:underline">
                {enlace.texto}
              </Link>
            ))}
        </nav>
        <div className="flex items-center gap-3 text-sm">
          {sesion && <span>{sesion.usuario.nombre}</span>}
          <form action={cerrarSesion}>
            <Boton type="submit" variante="secundario">
              Salir
            </Boton>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-4 p-6">{children}</main>
    </div>
  );
}

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="mb-3 text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

/** Pantalla para quien no tiene el permiso. La API igual lo bloquea. */
export function SinPermiso({ sesion }: { sesion: RespuestaSesion }) {
  return (
    <Marco sesion={sesion}>
      <Seccion titulo="Sin permiso">
        <p className="text-sm text-slate-600">
          Tu rol no permite ver esta pantalla. Si la necesitas, pídeselo a un administrador.
        </p>
      </Seccion>
    </Marco>
  );
}

export function ErrorSesion({ mensaje }: { mensaje: string }) {
  return (
    <Marco>
      <Aviso tipo="error">{mensaje}</Aviso>
    </Marco>
  );
}
