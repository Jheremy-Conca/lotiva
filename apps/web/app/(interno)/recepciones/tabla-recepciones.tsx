import { formatearMonto, type RecepcionResumen } from '@lotiva/shared';
import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatearDia } from '@/lib/formato';
import { EstadoRecepcionInsignia } from './estado-recepcion';

/** Recepciones en una tabla. La columna de costo solo aparece si la API lo envía. */
export function TablaRecepciones({
  elementos,
  conOrden = true,
}: {
  elementos: RecepcionResumen[];
  conOrden?: boolean;
}) {
  const conCosto = elementos.some((r) => r.costoTotal !== null);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Número</TableHead>
          {conOrden && <TableHead>Orden</TableHead>}
          <TableHead>Proveedor</TableHead>
          <TableHead>Almacén</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Factura / guía</TableHead>
          <TableHead>Estado</TableHead>
          {conCosto && <TableHead className="text-right">Costo</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {elementos.map((recepcion) => (
          <TableRow key={recepcion.id}>
            <TableCell className="font-medium tabular-nums">
              <Link className="hover:underline" href={`/recepciones/${recepcion.id}`}>
                {recepcion.numero}
              </Link>
            </TableCell>
            {conOrden && <TableCell className="tabular-nums">{recepcion.orden.numero}</TableCell>}
            <TableCell className="max-w-64 truncate">{recepcion.proveedor.nombre}</TableCell>
            <TableCell>{recepcion.almacen.nombre}</TableCell>
            <TableCell className="tabular-nums">{formatearDia(recepcion.fecha)}</TableCell>
            <TableCell className="tabular-nums">
              {[recepcion.factura, recepcion.guia].filter(Boolean).join(' · ')}
            </TableCell>
            <TableCell>
              <EstadoRecepcionInsignia estado={recepcion.estado} />
            </TableCell>
            {conCosto && (
              <TableCell className="text-right tabular-nums">
                {recepcion.costoTotal ? formatearMonto(recepcion.costoTotal, 'PEN') : ''}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
