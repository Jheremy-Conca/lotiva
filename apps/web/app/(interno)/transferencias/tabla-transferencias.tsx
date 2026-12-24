import type { TransferenciaResumen } from '@lotiva/shared';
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

export function TablaTransferencias({ elementos }: { elementos: TransferenciaResumen[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Número</TableHead>
          <TableHead>Desde</TableHead>
          <TableHead>Hacia</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Nota</TableHead>
          <TableHead className="text-right">Productos</TableHead>
          <TableHead>Registró</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {elementos.map((transferencia) => (
          <TableRow key={transferencia.id}>
            <TableCell className="font-medium tabular-nums">
              <Link className="hover:underline" href={`/transferencias/${transferencia.id}`}>
                {transferencia.numero}
              </Link>
            </TableCell>
            <TableCell>{transferencia.origen.nombre}</TableCell>
            <TableCell>{transferencia.destino.nombre}</TableCell>
            <TableCell className="tabular-nums">{formatearDia(transferencia.fecha)}</TableCell>
            <TableCell className="max-w-64 truncate">{transferencia.nota ?? ''}</TableCell>
            <TableCell className="text-right tabular-nums">{transferencia.productos}</TableCell>
            <TableCell>{transferencia.creadoPor.nombre}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
