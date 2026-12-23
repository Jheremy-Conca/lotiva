import { datosEmpresaSchema } from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '../../lib/api';
import { obtenerSesion } from '../../lib/sesion';
import { ErrorSesion, Marco, Seccion, SinPermiso } from '../componentes/marco';
import { Aviso } from '../componentes/ui';
import { FormularioEmpresa, FormularioLogo } from './empresa-cliente';

export default async function Empresa() {
  const resultado = await obtenerSesion();
  if (resultado.tipo === 'error') return <ErrorSesion mensaje={resultado.mensaje} />;
  const { sesion } = resultado;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('empresa.ver')) return <SinPermiso sesion={sesion} />;

  const { estado, cuerpo } = await llamarApi('/empresa');
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) {
    return (
      <Marco sesion={sesion}>
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      </Marco>
    );
  }
  const empresa = datosEmpresaSchema.parse(cuerpo);
  const puedeEditar = sesion.permisos.includes('empresa.editar');

  return (
    <Marco sesion={sesion}>
      <Seccion titulo="Datos de la empresa">
        {puedeEditar ? (
          <FormularioEmpresa empresa={empresa} />
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
            <dt className="text-muted-foreground">RUC</dt>
            <dd>{empresa.ruc}</dd>
            <dt className="text-muted-foreground">Razón social</dt>
            <dd>{empresa.razonSocial}</dd>
            <dt className="text-muted-foreground">Nombre comercial</dt>
            <dd>{empresa.nombreComercial ?? '—'}</dd>
            <dt className="text-muted-foreground">Dirección</dt>
            <dd>{empresa.direccion ?? '—'}</dd>
          </dl>
        )}
      </Seccion>
      <Seccion titulo="Logo">
        {empresa.logoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/empresa/logo?v=${empresa.logoId}`}
            alt={`Logo de ${empresa.nombreComercial ?? empresa.razonSocial}`}
            className="mb-3 h-24 w-auto max-w-64 rounded border border-border object-contain p-2"
          />
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">La empresa todavía no tiene logo.</p>
        )}
        {puedeEditar && <FormularioLogo tieneLogo={empresa.logoId !== null} />}
      </Seccion>
    </Marco>
  );
}
