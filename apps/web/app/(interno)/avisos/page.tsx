import {
  ETIQUETAS_TIPOS_AVISO,
  TIPOS_AVISO_ATENDIBLES,
  respuestaAvisosSchema,
  type Aviso as AvisoDatos,
  type TipoAvisoAtendible,
} from '@lotiva/shared';
import { BadgeCheck, Clock, FileText, Inbox } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { MarcarAtendido } from './marcar-atendido';

const esAtendible = (tipo: string): tipo is TipoAvisoAtendible =>
  (TIPOS_AVISO_ATENDIBLES as readonly string[]).includes(tipo);

/** Avisos de la persona: lo más antiguo primero. Se calculan al abrir la pantalla. */
export default async function Avisos({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('empresa.ver')) return <SinPermiso />;

  const pagina = Math.max(1, Number.parseInt((await searchParams).pagina ?? '1', 10) || 1);
  const { estado, cuerpo } = await llamarApi(`/avisos?pagina=${String(pagina)}`);
  if (estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Avisos"
        descripcion="Clientes que esperan su proforma, proformas sin respuesta y descuentos por aprobar. Desaparecen solos al atenderlos."
      />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <Lista respuesta={respuestaAvisosSchema.parse(cuerpo)} />
      )}
    </>
  );
}

function Lista({ respuesta }: { respuesta: ReturnType<typeof respuestaAvisosSchema.parse> }) {
  if (respuesta.total === 0) {
    return (
      <Vacio titulo="No tienes avisos">
        Aquí salen tus clientes sin atender y tus proformas sin respuesta después de unos días, y
        los descuentos que te toca aprobar.
      </Vacio>
    );
  }
  return (
    <>
      <ul className="grid gap-3" aria-label="Lista de avisos">
        {respuesta.elementos.map((aviso) => (
          <Tarjeta key={`${aviso.tipo}-${aviso.id}`} aviso={aviso} />
        ))}
      </ul>
      <Paginacion
        total={respuesta.total}
        pagina={respuesta.pagina}
        porPagina={respuesta.porPagina}
        unidad={['aviso', 'avisos']}
        enlace={(numero) => `/avisos?pagina=${String(numero)}`}
      />
    </>
  );
}

function hace(dias: number): string {
  if (dias === 0) return 'hoy';
  return dias === 1 ? 'hace 1 día' : `hace ${String(dias)} días`;
}

function Tarjeta({ aviso }: { aviso: AvisoDatos }) {
  const etiqueta = ETIQUETAS_TIPOS_AVISO[aviso.tipo];
  const enlace =
    aviso.tipo === 'cliente_sin_atender'
      ? `/solicitudes?vista=por_cotizar&busqueda=${encodeURIComponent(aviso.cliente)}`
      : `/proformas/${aviso.id}`;
  const icono =
    aviso.tipo === 'cliente_sin_atender' ? (
      <Inbox />
    ) : aviso.tipo === 'proforma_sin_respuesta' ? (
      <FileText />
    ) : (
      <BadgeCheck />
    );
  const explicacion =
    aviso.tipo === 'cliente_sin_atender'
      ? `Pidió ${hace(aviso.dias)} (${formatearDia(aviso.desde)}) y todavía no tiene proforma.`
      : aviso.tipo === 'proforma_sin_respuesta'
        ? `Emitida ${hace(aviso.dias)} (${formatearDia(aviso.desde)}), sin pedido ni respuesta.`
        : `${aviso.vendedor} da un descuento sobre el tope: apruébalo para que pueda emitir.`;
  return (
    <li
      className="rounded-lg border bg-card p-4 shadow-xs"
      aria-label={`${etiqueta}: ${aviso.cliente}`}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant={aviso.tipo === 'descuento_por_aprobar' ? 'default' : 'secondary'}>
          {etiqueta}
        </Badge>
        {aviso.tipo !== 'descuento_por_aprobar' && (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Clock className="size-3.5" />
            {hace(aviso.dias)}
          </span>
        )}
      </div>
      <p className="mt-2 font-medium">{aviso.cliente}</p>
      <p className="text-sm break-words text-muted-foreground">
        {aviso.tipo === 'cliente_sin_atender' ? `«${aviso.detalle}»` : aviso.detalle}
      </p>
      <p className="mt-1 text-sm">{explicacion}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" asChild>
          <Link href={enlace}>
            {icono}
            {aviso.tipo === 'cliente_sin_atender'
              ? 'Ver solicitud'
              : aviso.tipo === 'proforma_sin_respuesta'
                ? 'Ver proforma'
                : 'Revisar descuento'}
          </Link>
        </Button>
        {esAtendible(aviso.tipo) && <MarcarAtendido tipo={aviso.tipo} id={aviso.id} />}
      </div>
    </li>
  );
}
