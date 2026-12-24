import { formatearCantidad, type FraccionamientoResumen } from '@lotiva/shared';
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

export function TablaFraccionamientos({ elementos }: { elementos: FraccionamientoResumen[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Número</TableHead>
          <TableHead>Fecha</TableHead>
          <TableHead>Producto</TableHead>
          <TableHead>Lote</TableHead>
          <TableHead>Almacén</TableHead>
          <TableHead className="text-right">Envases</TableHead>
          <TableHead className="text-right">Merma</TableHead>
          <TableHead>Registró</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {elementos.map((f) => (
          <TableRow key={f.id}>
            <TableCell className="font-medium tabular-nums">
              <Link className="hover:underline" href={`/fraccionamientos/${f.id}`}>
                {f.numero}
              </Link>
            </TableCell>
            <TableCell className="tabular-nums">{formatearDia(f.fecha)}</TableCell>
            <TableCell>
              <span className="tabular-nums text-muted-foreground">{f.producto.codigo}</span>{' '}
              {f.producto.descripcion}
            </TableCell>
            <TableCell className="font-medium">{f.lote}</TableCell>
            <TableCell>{f.almacen.nombre}</TableCell>
            <TableCell className="text-right tabular-nums">
              {f.envases.toLocaleString('es-PE')} {f.presentacion}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatearCantidad(f.merma)} {f.producto.unidad}
            </TableCell>
            <TableCell>{f.creadoPor.nombre}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
