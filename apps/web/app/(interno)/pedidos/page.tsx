import { formatearMonto, respuestaPedidosSchema, type RespuestaPedidos } from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { EstadoPedidoInsignia } from './estado-pedido';
import { FiltrosPedidos } from './filtros-pedidos';

type Parametros = { busqueda?: string; estado?: string; pagina?: string };

const formatoDia = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
});

export default async function Pedidos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('pedidos.ver')) return <SinPermiso />;

  const parametros = await searchParams;
  const busqueda = parametros.busqueda ?? '';
  const estado = parametros.estado ?? '';
  const consulta = new URLSearchParams();
  if (busqueda) consulta.set('busqueda', busqueda);
  if (estado) consulta.set('estado', estado);
  if (parametros.pagina) consulta.set('pagina', parametros.pagina);
  const lista = await llamarApi(`/pedidos?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Pedidos"
        descripcion="Proformas que el cliente aceptó. Al aprobar un pedido se reserva su stock; al anularlo, se libera. Se crean desde la proforma emitida."
      />
      <Seccion titulo="Lista de pedidos">
        <FiltrosPedidos key={`${busqueda}|${estado}`} busqueda={busqueda} estado={estado} />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={respuestaPedidosSchema.parse(lista.cuerpo)}
            busqueda={busqueda}
            estado={estado}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  busqueda,
  estado,
}: {
  datos: RespuestaPedidos;
  busqueda: string;
  estado: string;
}) {
  if (datos.elementos.length === 0) {
    return busqueda || estado ? (
      <Vacio titulo="Ningún pedido coincide">Prueba con otra búsqueda o estado.</Vacio>
    ) : (
      <Vacio titulo="Todavía no hay pedidos">
        Abre una proforma emitida y usa «Crear pedido» cuando el cliente la acepte.
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    if (estado) parametros.set('estado', estado);
    return `/pedidos?${parametros.toString()}`;
  };
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Número</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Proforma</TableHead>
            <TableHead>Almacén</TableHead>
            <TableHead>Vendedor</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="font-medium tabular-nums">
                <Link href={`/pedidos/${p.id}`} className="underline-offset-4 hover:underline">
                  {p.numero}
                </Link>
              </TableCell>
              <TableCell className="tabular-nums">
                {formatoDia.format(new Date(p.creadoEn))}
              </TableCell>
              <TableCell>{p.cliente.nombre}</TableCell>
              <TableCell className="tabular-nums">{p.proforma.numero}</TableCell>
              <TableCell>{p.almacen.nombre}</TableCell>
              <TableCell className="text-muted-foreground">{p.vendedor.nombre}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearMonto(p.total, p.moneda)}
              </TableCell>
              <TableCell>
                <EstadoPedidoInsignia estado={p.estado} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['pedido', 'pedidos']}
        enlace={enlace}
      />
    </>
  );
}
