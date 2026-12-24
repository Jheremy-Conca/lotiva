import {
  configuracionProformasSchema,
  datosEmpresaSchema,
  opcionesVentasSchema,
} from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../componentes/marco';
import { Aviso } from '../../componentes/ui';
import { FormularioEmpresa, FormularioLogo } from './empresa-cliente';
import { OpcionVencimiento } from './inventario-cliente';
import { FormularioProformas, ProximoNumero } from './proformas-cliente';
import { FormularioVentas } from './ventas-cliente';

export default async function Empresa() {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('empresa.ver')) return <SinPermiso />;

  const { estado, cuerpo } = await llamarApi('/empresa');
  if (estado === 401) redirect('/iniciar-sesion');
  if (estado !== 200) {
    return (
      <>
        <Encabezado titulo="Empresa" />
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      </>
    );
  }
  const empresa = datosEmpresaSchema.parse(cuerpo);
  const [proformas, ventas] = await Promise.all([
    llamarApi('/proformas/configuracion'),
    llamarApi('/empresa/ventas'),
  ]);
  const opcionesVentas = ventas.estado === 200 ? opcionesVentasSchema.parse(ventas.cuerpo) : null;
  const configuracion =
    proformas.estado === 200 ? configuracionProformasSchema.parse(proformas.cuerpo) : null;
  const puedeEditar = sesion.permisos.includes('empresa.editar');

  return (
    <>
      <Encabezado
        titulo="Empresa"
        descripcion={
          puedeEditar
            ? 'Datos que se usan en el sistema y en los documentos. Los cambios quedan en la auditoría.'
            : 'Datos de la empresa. Solo quien tiene permiso puede cambiarlos.'
        }
      />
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
        <div className="space-y-4">
          {empresa.logoId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/empresa/logo?v=${empresa.logoId}`}
              alt={`Logo de ${empresa.nombreComercial ?? empresa.razonSocial}`}
              className="h-24 w-auto max-w-64 rounded-md border bg-white object-contain p-2"
            />
          ) : (
            <p className="text-sm text-muted-foreground">La empresa todavía no tiene logo.</p>
          )}
          {puedeEditar && (
            <FormularioLogo
              // Tras subir o quitar el logo, el formulario vuelve a empezar.
              key={empresa.logoId ?? 'sin-logo'}
              tieneLogo={empresa.logoId !== null}
            />
          )}
        </div>
      </Seccion>
      <Seccion titulo="Proformas">
        {!configuracion ? (
          <Aviso tipo="error">{mensajeDeError(proformas.cuerpo)}</Aviso>
        ) : (
          <>
            <ProximoNumero configuracion={configuracion} />
            {puedeEditar ? (
              <FormularioProformas configuracion={configuracion} />
            ) : (
              <dl className="grid gap-3 text-sm sm:grid-cols-[12rem_1fr]">
                <dt className="text-muted-foreground">IGV</dt>
                <dd>{configuracion.tasaIgv} %</dd>
                <dt className="text-muted-foreground">Días de vigencia</dt>
                <dd>{configuracion.diasVigencia}</dd>
                <dt className="text-muted-foreground">Condiciones de pago</dt>
                <dd>{configuracion.condicionesPago.join(', ') || '—'}</dd>
              </dl>
            )}
          </>
        )}
      </Seccion>
      <Seccion
        titulo="Ventas"
        descripcion="Descuentos que da el vendedor sin aprobación y cuándo salen los avisos."
      >
        {!opcionesVentas ? (
          <Aviso tipo="error">{mensajeDeError(ventas.cuerpo)}</Aviso>
        ) : puedeEditar ? (
          <FormularioVentas opciones={opcionesVentas} />
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-[16rem_1fr]">
            <dt className="text-muted-foreground">Tope de descuento sin aprobación</dt>
            <dd>{opcionesVentas.topeDescuento} %</dd>
            <dt className="text-muted-foreground">Aviso de cliente sin atender</dt>
            <dd>{opcionesVentas.diasAvisoSolicitud} días</dd>
            <dt className="text-muted-foreground">Aviso de proforma sin respuesta</dt>
            <dd>{opcionesVentas.diasAvisoProforma} días</dd>
          </dl>
        )}
      </Seccion>
      <Seccion titulo="Inventario">
        {puedeEditar ? (
          <OpcionVencimiento obligatorio={empresa.vencimientoObligatorio} />
        ) : (
          <p className="text-sm">
            Lote y vencimiento:{' '}
            {empresa.vencimientoObligatorio
              ? 'obligatorios en todo ingreso'
              : 'vencimiento opcional'}
          </p>
        )}
      </Seccion>
      <Seccion titulo="Almacenes" descripcion="Lugares donde la empresa guarda su stock.">
        <Button variant="outline" asChild>
          <Link href="/empresa/almacenes">Ver almacenes</Link>
        </Button>
      </Seccion>
    </>
  );
}
