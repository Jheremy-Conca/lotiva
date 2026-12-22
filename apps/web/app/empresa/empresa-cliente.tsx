'use client';

import { TIPOS_LOGO, type DatosEmpresa } from '@lotiva/shared';
import { useActionState, useState } from 'react';
import { guardarEmpresa, quitarLogo, subirLogo, type EstadoAccion } from '../acciones';
import { Aviso, Boton, Campo } from '../componentes/ui';

const INICIAL: EstadoAccion = { tipo: 'inicial', mensaje: '' };

export function FormularioEmpresa({ empresa }: { empresa: DatosEmpresa }) {
  const [estado, accion, pendiente] = useActionState(guardarEmpresa, INICIAL);
  return (
    <form action={accion}>
      {estado.tipo !== 'inicial' && <Aviso tipo={estado.tipo}>{estado.mensaje}</Aviso>}
      <Campo etiqueta="RUC (no se puede cambiar)" value={empresa.ruc} readOnly disabled />
      <Campo
        etiqueta="Razón social"
        name="razonSocial"
        defaultValue={empresa.razonSocial}
        required
        maxLength={200}
      />
      <Campo
        etiqueta="Nombre comercial"
        name="nombreComercial"
        defaultValue={empresa.nombreComercial ?? ''}
        maxLength={200}
      />
      <Campo
        etiqueta="Dirección"
        name="direccion"
        defaultValue={empresa.direccion ?? ''}
        maxLength={300}
      />
      <Boton type="submit" disabled={pendiente}>
        {pendiente ? 'Guardando…' : 'Guardar datos'}
      </Boton>
    </form>
  );
}

export function FormularioLogo({ tieneLogo }: { tieneLogo: boolean }) {
  const [estado, accion, pendiente] = useActionState(subirLogo, INICIAL);
  const [estadoQuitar, accionQuitar, quitando] = useActionState(quitarLogo, INICIAL);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const aviso = estado.tipo !== 'inicial' ? estado : estadoQuitar;

  return (
    <div>
      {aviso.tipo !== 'inicial' && <Aviso tipo={aviso.tipo}>{aviso.mensaje}</Aviso>}
      <form action={accion} className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            {tieneLogo ? 'Cambiar logo' : 'Subir logo'} (PNG, JPG o WebP, hasta 1 MB)
          </span>
          <input
            type="file"
            name="logo"
            accept={TIPOS_LOGO.join(',')}
            required
            className="text-sm"
            onChange={(evento) => {
              const archivo = evento.currentTarget.files?.[0];
              if (vistaPrevia) URL.revokeObjectURL(vistaPrevia);
              setVistaPrevia(archivo ? URL.createObjectURL(archivo) : null);
            }}
          />
        </label>
        {vistaPrevia && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={vistaPrevia}
            alt="Vista previa del logo"
            className="h-16 w-auto max-w-40 rounded border border-slate-200 object-contain p-1"
          />
        )}
        <Boton type="submit" disabled={pendiente}>
          {pendiente ? 'Subiendo…' : 'Guardar logo'}
        </Boton>
      </form>
      {tieneLogo && (
        <form action={accionQuitar} className="mt-3 flex items-center gap-2 text-sm">
          {confirmar ? (
            <>
              <span>¿Quitar el logo?</span>
              <Boton type="submit" disabled={quitando}>
                Sí, quitar
              </Boton>
              <Boton
                type="button"
                variante="secundario"
                onClick={() => {
                  setConfirmar(false);
                }}
              >
                Cancelar
              </Boton>
            </>
          ) : (
            <Boton
              type="button"
              variante="secundario"
              onClick={() => {
                setConfirmar(true);
              }}
            >
              Quitar logo
            </Boton>
          )}
        </form>
      )}
    </div>
  );
}
