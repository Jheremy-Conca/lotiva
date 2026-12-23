import { formatearMonto, type AjusteResumen } from '@lotiva/shared';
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
import { TipoAjusteInsignia } from './tipo-ajuste';

/** Ajustes en una tabla. La columna de costo solo aparece si la API lo envía. */
export function TablaAjustes({ elementos }: { elementos: AjusteResumen[] }) {
  const conCosto = elementos.some((a) => a.costoTotal !== null);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Número</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Almacén</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Motivo</TableHead>
          <TableHead className="text-right">Productos</TableHead>
          <TableHead>Registró</TableHead>
          {conCosto && <TableHead className="text-right">Costo</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {elementos.map((ajuste) => (
          <TableRow key={ajuste.id}>
            <TableCell className="font-medium tabular-nums">
              <Link className="hover:underline" href={`/ajustes/${ajuste.id}`}>
                {ajuste.numero}
              </Link>
            </TableCell>
            <TableCell>
              <TipoAjusteInsignia tipo={ajuste.tipo} />
            </TableCell>
            <TableCell>{ajuste.almacen.nombre}</TableCell>
            <TableCell className="tabular-nums">{formatearDia(ajuste.fecha)}</TableCell>
            <TableCell className="max-w-64 truncate">{ajuste.motivo}</TableCell>
            <TableCell className="text-right tabular-nums">{ajuste.productos}</TableCell>
            <TableCell>{ajuste.creadoPor.nombre}</TableCell>
            {conCosto && (
              <TableCell className="text-right tabular-nums">
                {ajuste.costoTotal ? formatearMonto(ajuste.costoTotal, 'PEN') : ''}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
