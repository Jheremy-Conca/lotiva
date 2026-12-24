'use client';

import {
  compararCantidades,
  estaVencido,
  formatearCantidad,
  normalizarCantidad,
  ordenarPorIngreso,
  proponerLotes,
  sumarCantidades,
  type LoteDisponible,
  type Unidad,
} from '@lotiva/shared';
import { LoaderCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Aviso } from '../../componentes/ui';

/** Un producto del que se sacan lotes de un almacén (salida, merma o transferencia). */
export interface BloqueSalida {
  /** Solo para la pantalla. */
  clave: string;
  productoId: string;
  codigo: string;
  nombre: string;
  unidad: Unidad;
  /** Lo que se quiere sacar. */
  total: string;
  /** Lotes con stock en el almacén; null mientras cargan. */
  lotes: LoteDisponible[] | null;
  errorLotes: string | null;
  /** Cuánto sale de cada lote, por código de lote. */
  sacar: Record<string, string>;
}

const CANTIDAD = /^\d{1,12}(\.\d{1,6})?$/;
export const esCantidad = (valor: string) => CANTIDAD.test(normalizarCantidad(valor));

/** Lo que se saca de cada lote, por orden de ingreso, sin filas vacías ni en cero. */
export function salidas(bloque: BloqueSalida): { lote: string; cantidad: string }[] {
  return ordenarPorIngreso(bloque.lotes ?? [])
    .map((l) => ({ lote: l.lote, cantidad: normalizarCantidad(bloque.sacar[l.lote] ?? '') }))
    .filter((s) => s.cantidad !== '' && !/^0*\.?0*$/.test(s.cantidad));
}

/** Al escribir el total, propone los lotes: primero en entrar, primero en salir, sin vencidos. */
export function proponerSalida<T extends BloqueSalida>(bloque: T, total: string, hoy: string): T {
  if (!esCantidad(total)) return { ...bloque, total, sacar: {} };
  const { lineas } = proponerLotes(bloque.lotes ?? [], normalizarCantidad(total), hoy);
  return { ...bloque, total, sacar: Object.fromEntries(lineas.map((l) => [l.lote, l.cantidad])) };
}

/** Cantidad que sale y tabla de lotes con lo que sale de cada uno. */
export function LotesSalida({
  bloque,
  hoy,
  almacen,
  numerar,
  cambiarTotal,
  cambiarLote,
}: {
  bloque: BloqueSalida;
  hoy: string;
  almacen: string;
  numerar: (lote: string) => number | null;
  cambiarTotal: (total: string) => void;
  cambiarLote: (lote: string, cantidad: string) => void;
}) {
  const id = `salida-${bloque.clave}`;
  if (bloque.errorLotes) return <Aviso tipo="error">{bloque.errorLotes}</Aviso>;
  if (bloque.lotes === null) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" /> Cargando lotes…
      </p>
    );
  }
  if (bloque.lotes.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {bloque.codigo} no tiene stock en {almacen}. Quítalo para seguir.
      </p>
    );
  }
  const lotes = ordenarPorIngreso(bloque.lotes);
  const disponible = lotes
    .filter((l) => !estaVencido(l.vencimiento, hoy))
    .reduce((suma, l) => sumarCantidades(suma, l.cantidad), '0');
  const pide = esCantidad(bloque.total) ? normalizarCantidad(bloque.total) : null;
  const faltante = pide !== null && compararCantidades(pide, disponible) > 0;
  return (
    <div className="grid gap-3">
      <div className="grid max-w-xs gap-2">
        <Label htmlFor={`${id}-total`}>Cantidad que sale ({bloque.unidad})</Label>
        <Input
          id={`${id}-total`}
          inputMode="decimal"
          className="text-right tabular-nums"
          value={bloque.total}
          onChange={(evento) => {
            cambiarTotal(evento.target.value);
          }}
        />
      </div>
      {faltante && (
        <p className="text-sm text-destructive">
          Solo hay {formatearCantidad(disponible)} {bloque.unidad} sin vencer en {almacen}.
        </p>
      )}
      <table className="w-full text-sm">
        <caption className="sr-only">Lotes de {bloque.codigo}</caption>
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="w-12 py-1 font-normal">Línea</th>
            <th className="py-1 font-normal">Lote</th>
            <th className="py-1 font-normal">Vence</th>
            <th className="py-1 pr-4 text-right font-normal">Hay</th>
            <th className="w-40 py-1 text-right font-normal">Sale</th>
          </tr>
        </thead>
        <tbody>
          {lotes.map((lote) => {
            const numero = numerar(lote.lote);
            const vencido = estaVencido(lote.vencimiento, hoy);
            return (
              <tr key={lote.lote} className="border-t">
                <td className="py-1 tabular-nums text-muted-foreground">{numero ?? ''}</td>
                <td className="py-1 font-medium">{lote.lote}</td>
                <td className="py-1 tabular-nums">
                  {lote.vencimiento ? lote.vencimiento.split('-').reverse().join('/') : '—'}{' '}
                  {vencido && (
                    <Badge variant="outline" className="ml-1 text-destructive">
                      Vencido
                    </Badge>
                  )}
                </td>
                <td className="py-1 pr-4 text-right tabular-nums">
                  {formatearCantidad(lote.cantidad)} {bloque.unidad}
                </td>
                <td className="py-1">
                  <Input
                    aria-label={`Sale del lote ${lote.lote}`}
                    inputMode="decimal"
                    className="ml-auto w-36 text-right tabular-nums"
                    value={bloque.sacar[lote.lote] ?? ''}
                    onChange={(evento) => {
                      cambiarLote(lote.lote, evento.target.value);
                    }}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
