import {
  ETIQUETAS_VISTAS_BANDEJA,
  VISTAS_BANDEJA,
  respuestaSolicitudesSchema,
  type RespuestaSolicitudes,
  type VistaBandeja,
} from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { FiltrosSolicitudes } from './filtros-solicitudes';
import { NuevaSolicitud } from './nueva-solicitud';
import { TarjetaSolicitud } from './tarjeta-solicitud';

type Parametros = { vista?: string; busqueda?: string; vendedorId?: string; pagina?: string };

const esVista = (valor: string | undefined): valor is VistaBandeja =>
  (VISTAS_BANDEJA as readonly string[]).includes(valor ?? '');

const VACIOS: Readonly<Record<VistaBandeja, [string, string]>> = {
  por_seguir: [
    'Nada pendiente para hoy',
    'Las solicitudes con acción para hoy o atrasadas salen aquí.',
  ],
  por_cotizar: ['No hay solicitudes por cotizar', 'Registra arriba lo que te pida un cliente.'],
  enviadas: [
    'No hay proformas enviadas en seguimiento',
    'Marca una solicitud como enviada al mandar su proforma.',
  ],
  ganadas: ['Todavía no hay solicitudes ganadas', ''],
  perdidas: ['No hay solicitudes perdidas', ''],
};

export default async function Solicitudes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('solicitudes.usar')) return <SinPermiso />;

  const parametros = await searchParams;
  const vista: VistaBandeja = esVista(parametros.vista) ? parametros.vista : 'por_seguir';
  const busqueda = parametros.busqueda ?? '';
  const vendedorId = parametros.vendedorId ?? '';
  const consulta = new URLSearchParams({ vista });
  if (busqueda) consulta.set('busqueda', busqueda);
  if (vendedorId) consulta.set('vendedorId', vendedorId);
  if (parametros.pagina) consulta.set('pagina', parametros.pagina);
  const lista = await llamarApi(`/solicitudes?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');
  const datos = lista.estado === 200 ? respuestaSolicitudesSchema.parse(lista.cuerpo) : null;
  const veTodas = sesion.permisos.includes('solicitudes.ver_todas');

  const enlace = (cambios: Partial<Record<keyof Parametros, string>>) => {
    const p = new URLSearchParams();
    const valores = { vista, busqueda, vendedorId, ...cambios };
    for (const [clave, valor] of Object.entries(valores)) if (valor) p.set(clave, valor);
    return `/solicitudes?${p.toString()}`;
  };

  return (
    <>
      <Encabezado
        titulo="Solicitudes"
        descripcion={
          veTodas
            ? 'Lo que piden los clientes y su próxima acción, de todos los vendedores. Las atrasadas salen primero.'
            : 'Lo que te piden tus clientes y tu próxima acción. Las atrasadas salen primero.'
        }
      />
      <NuevaSolicitud
        vendedores={veTodas ? (datos?.vendedores ?? []) : []}
        usuarioId={sesion.usuario.id}
      />
      <Seccion titulo="Bandeja">
        <nav
          aria-label="Pestañas de la bandeja"
          className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1"
        >
          {VISTAS_BANDEJA.map((v) => (
            <Link
              key={v}
              href={enlace({ vista: v, pagina: '' })}
              aria-current={v === vista ? 'page' : undefined}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-sm whitespace-nowrap',
                v === vista
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'hover:bg-muted',
              )}
            >
              {ETIQUETAS_VISTAS_BANDEJA[v]}
              {datos && (
                <span
                  className="tabular-nums opacity-80"
                  aria-label={`${String(datos.conteos[v])} solicitudes`}
                >
                  {datos.conteos[v]}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <FiltrosSolicitudes
          key={`${busqueda}|${vendedorId}`}
          vista={vista}
          busqueda={busqueda}
          vendedorId={vendedorId}
          vendedores={veTodas ? (datos?.vendedores ?? []) : []}
        />
        {!datos ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={datos}
            vista={vista}
            filtrada={Boolean(busqueda || vendedorId)}
            veTodas={veTodas}
            puedeCotizar={sesion.permisos.includes('proformas.crear')}
            enlace={(pagina) => enlace({ pagina: String(pagina) })}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  vista,
  filtrada,
  veTodas,
  puedeCotizar,
  enlace,
}: {
  datos: RespuestaSolicitudes;
  vista: VistaBandeja;
  filtrada: boolean;
  veTodas: boolean;
  puedeCotizar: boolean;
  enlace: (pagina: number) => string;
}) {
  if (datos.elementos.length === 0) {
    const [titulo, texto] = filtrada
      ? ['Ninguna solicitud coincide', 'Prueba con otra búsqueda o vendedor.']
      : VACIOS[vista];
    return <Vacio titulo={titulo}>{texto || undefined}</Vacio>;
  }
  return (
    <>
      <ul className="grid gap-3" aria-label="Solicitudes">
        {datos.elementos.map((s) => (
          <TarjetaSolicitud
            key={`${s.id}-${s.actualizadoEn}`}
            solicitud={s}
            hoy={datos.hoy}
            mostrarVendedor={veTodas}
            puedeCotizar={puedeCotizar}
          />
        ))}
      </ul>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['solicitud', 'solicitudes']}
        enlace={enlace}
      />
    </>
  );
}
