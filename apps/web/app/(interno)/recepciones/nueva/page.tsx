import {
  ordenPorRecibirSchema,
  respuestaOrdenesPorRecibirSchema,
  type RespuestaOrdenesPorRecibir,
} from '@lotiva/shared';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../../componentes/marco';
import { Paginacion } from '../../../componentes/paginacion';
import { Aviso } from '../../../componentes/ui';
import { EstadoOrdenInsignia } from '../../ordenes-compra/estado-orden';
import { FormularioRecepcion } from '../formulario-recepcion';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Parametros = { orden?: string; busqueda?: string; pagina?: string };

export default async function NuevaRecepcion({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.mover')) return <SinPermiso />;
  const parametros = await searchParams;

  if (parametros.orden && UUID.test(parametros.orden)) {
    const respuesta = await llamarApi(`/recepciones/ordenes/${parametros.orden}`);
    if (respuesta.estado === 401) redirect('/iniciar-sesion');
    if (respuesta.estado !== 200) {
      return (
        <>
          <Encabezado titulo="Recibir compra" />
          <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
          <div>
            <Button variant="outline" asChild>
              <Link href="/recepciones/nueva">Elegir otra orden</Link>
            </Button>
          </div>
        </>
      );
    }
    const orden = ordenPorRecibirSchema.parse(respuesta.cuerpo);
    return (
      <>
        <Encabezado
          titulo={`Recibir ${orden.numero}`}
          descripcion={`${orden.proveedor.nombre} · en ${orden.almacen.nombre}`}
        />
        <FormularioRecepcion
          orden={orden}
          pideTipoCambio={sesion.permisos.includes('inventario.costos')}
        />
      </>
    );
  }

  const consulta = new URLSearchParams();
  if (parametros.busqueda) consulta.set('busqueda', parametros.busqueda);
  if (parametros.pagina) consulta.set('pagina', parametros.pagina);
  const lista = await llamarApi(`/recepciones/ordenes?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Recibir compra"
        descripcion="Elige la orden de compra que llegó. Solo aparecen las emitidas con algo por recibir."
      />
      <Seccion titulo="Órdenes por recibir">
        <form
          role="search"
          aria-label="Buscar órdenes por recibir"
          className="mb-4 grid items-end gap-3 sm:grid-cols-[1fr_auto]"
        >
          <div className="grid gap-2">
            <Label htmlFor="por-recibir-busqueda">Buscar</Label>
            <Input
              id="por-recibir-busqueda"
              name="busqueda"
              placeholder="Número de orden o proveedor"
              defaultValue={parametros.busqueda ?? ''}
            />
          </div>
          <Button type="submit" variant="outline">
            <Search />
            Buscar
          </Button>
        </form>
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <OrdenesPorRecibir
            datos={respuestaOrdenesPorRecibirSchema.parse(lista.cuerpo)}
            busqueda={parametros.busqueda ?? ''}
          />
        )}
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/recepciones">Volver a recepciones</Link>
        </Button>
      </div>
    </>
  );
}

function OrdenesPorRecibir({
  datos,
  busqueda,
}: {
  datos: RespuestaOrdenesPorRecibir;
  busqueda: string;
}) {
  if (datos.elementos.length === 0) {
    return busqueda ? (
      <Vacio titulo="Ninguna orden por recibir coincide con la búsqueda" />
    ) : (
      <Vacio titulo="No hay órdenes por recibir">
        Una orden aparece aquí cuando se emite y mientras le falte algo por llegar.
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    return `/recepciones/nueva?${parametros.toString()}`;
  };
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Orden</TableHead>
            <TableHead>Proveedor</TableHead>
            <TableHead>Almacén</TableHead>
            <TableHead>Fecha</TableHead>
            <TableHead>Entrega</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>
              <span className="sr-only">Acción</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((orden) => (
            <TableRow key={orden.id}>
              <TableCell className="font-medium tabular-nums">{orden.numero}</TableCell>
              <TableCell className="max-w-64 truncate">{orden.proveedor.nombre}</TableCell>
              <TableCell>{orden.almacen.nombre}</TableCell>
              <TableCell className="tabular-nums">{formatearDia(orden.fecha)}</TableCell>
              <TableCell className="tabular-nums">
                {orden.fechaEntrega ? formatearDia(orden.fechaEntrega) : '—'}
              </TableCell>
              <TableCell>
                <EstadoOrdenInsignia estado={orden.estado} />
              </TableCell>
              <TableCell className="text-right">
                <Button size="sm" asChild>
                  <Link
                    href={`/recepciones/nueva?orden=${orden.id}`}
                    aria-label={`Recibir ${orden.numero}`}
                  >
                    Recibir
                  </Link>
                </Button>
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
