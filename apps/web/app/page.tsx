import { NOMBRE_SISTEMA, respuestaSesionSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../lib/api';
import { cerrarSesion } from './acciones';
import { Aviso, Boton } from './componentes/ui';
import { ElegirEmpresa, FormularioInvitacion } from './inicio-cliente';

// Inicio provisional: muestra la sesión. Las pantallas completas llegan en la tarea 6.
export default async function Inicio() {
  const { estado, cuerpo } = await llamarApi('/sesion');
  if (estado === 401) redirect('/iniciar-sesion');

  if (estado !== 200) {
    return (
      <Marco>
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      </Marco>
    );
  }

  const sesion = respuestaSesionSchema.parse(cuerpo);
  const { empresaActiva } = sesion;
  return (
    <Marco nombre={sesion.usuario.nombre}>
      {sesion.empresas.length === 0 ? (
        <Seccion titulo="Sin empresa">
          <p className="text-sm text-slate-600">
            Todavía no perteneces a ninguna empresa. Pide a un administrador que te invite.
          </p>
        </Seccion>
      ) : empresaActiva ? (
        <Seccion titulo={empresaActiva.nombreComercial ?? empresaActiva.razonSocial}>
          <p className="text-sm text-slate-600">
            {empresaActiva.razonSocial} · Tu rol: <strong>{empresaActiva.rol.nombre}</strong>
          </p>
        </Seccion>
      ) : (
        <Seccion titulo="Elige una empresa">
          <p className="mb-3 text-sm text-slate-600">Perteneces a varias empresas.</p>
        </Seccion>
      )}

      {sesion.empresas.length > 1 && (
        <Seccion titulo="Tus empresas">
          <ElegirEmpresa empresas={sesion.empresas} activaId={empresaActiva?.id ?? null} />
        </Seccion>
      )}

      {sesion.permisos.includes('usuarios.invitar') && (
        <Seccion titulo="Invitar a una persona">
          <FormularioInvitacion />
        </Seccion>
      )}
    </Marco>
  );
}

function Marco({ nombre, children }: { nombre?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <span className="font-semibold">{NOMBRE_SISTEMA}</span>
        <div className="flex items-center gap-3 text-sm">
          {nombre && <span>{nombre}</span>}
          <form action={cerrarSesion}>
            <Boton type="submit" variante="secundario">
              Salir
            </Boton>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-4 p-6">{children}</main>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="mb-2 text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}
