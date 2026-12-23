import {
  formatearMonto,
  respuestaOrdenesCompraSchema,
  type RespuestaOrdenesCompra,
} from '@lotiva/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { EstadoOrdenInsignia } from './estado-orden';
import { FiltrosOrdenes } from './ordenes-cliente';

type Parametros = { busqueda?: string; estado?: string; pagina?: string };

export default async function OrdenesCompra({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('ordenes_compra.ver')) return <SinPermiso />;
  const puedeCrear = sesion.permisos.includes('ordenes_compra.editar');

  const parametros = await searchParams;
  const filtros = { busqueda: parametros.busqueda ?? '', estado: parametros.estado ?? '' };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const lista = await llamarApi(`/ordenes-compra?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Órdenes de compra"
        descripcion="Lo que se pide a los proveedores. El stock cambia al recibir, no al pedir."
      >
        {puedeCrear && (
          <Button asChild>
            <Link href="/ordenes-compra/nueva">
              <Plus />
              Nueva orden
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de órdenes">
        <FiltrosOrdenes
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <TablaOrdenes
            datos={respuestaOrdenesCompraSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeCrear={puedeCrear}
          />
        )}
      </Seccion>
    </>
  );
}

function TablaOrdenes({
  datos,
  filtros,
  puedeCrear,
}: {
  datos: RespuestaOrdenesCompra;
  filtros: Record<string, string>;
  puedeCrear: boolean;
}) {
  if (datos.elementos.length === 0) {
    return Object.values(filtros).some(Boolean) ? (
      <Vacio titulo="Ninguna orden coincide con la búsqueda">
        Prueba con otro número, proveedor o estado.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay órdenes de compra">
        {puedeCrear ? (
          <Link className="underline" href="/ordenes-compra/nueva">
            Crea la primera
          </Link>
        ) : null}
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) parametros.set(clave, valor);
    }
    return `/ordenes-compra?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Número</TableHead>
            <TableHead>Proveedor</TableHead>
            <TableHead>Almacén</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Entrega</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((orden) => (
            <TableRow key={orden.id}>
              <TableCell className="font-medium tabular-nums">
                <Link className="hover:underline" href={`/ordenes-compra/${orden.id}`}>
                  {orden.numero}
                </Link>
              </TableCell>
              <TableCell className="max-w-64 truncate">{orden.proveedor.nombre}</TableCell>
              <TableCell>{orden.almacen.nombre}</TableCell>
              <TableCell className="tabular-nums">{formatearDia(orden.fecha)}</TableCell>
              <TableCell className="tabular-nums">
                {orden.fechaEntrega ? (
                  formatearDia(orden.fechaEntrega)
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <EstadoOrdenInsignia estado={orden.estado} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearMonto(orden.total, orden.moneda)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['orden', 'órdenes']}
        enlace={enlace}
      />
    </>
  );
}
