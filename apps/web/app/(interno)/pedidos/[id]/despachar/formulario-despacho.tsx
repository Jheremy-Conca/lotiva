'use client';

import {
  compararCantidades,
  formatearCantidad,
  normalizarCantidad,
  sumarCantidades,
  type PreparacionDespacho,
  type ProductoParaDespacho,
} from '@lotiva/shared';
import { Truck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { registrarDespacho } from '../../../../acciones';
import { Aviso, Seccion } from '../../../../componentes/ui';

const fecha = (dia: string | null) =>
  dia ? dia.split('-').reverse().join('/') : 'Sin vencimiento';
const CANTIDAD = /^\d{1,12}(\.\d{1,6})?$/;

/** Cantidad por lote: empieza con la propuesta (vence antes, sale antes). */
type Cantidades = Record<string, string>;

function inicial(productos: readonly ProductoParaDespacho[]): Cantidades {
  const valores: Cantidades = {};
  for (const producto of productos) {
    for (const linea of producto.propuesta) valores[linea.loteId] = linea.cantidad;
  }
  return valores;
}

/** Suma de lo escrito en los lotes del producto, o null si algo no es una cantidad. */
function totalDe(producto: ProductoParaDespacho, cantidades: Cantidades): string | null {
  let total = '0';
  for (const lote of producto.lotes) {
    const valor = (cantidades[lote.loteId] ?? '').trim();
    if (valor === '') continue;
    if (!CANTIDAD.test(valor)) return null;
    total = sumarCantidades(total, valor);
  }
  return total;
}

export function FormularioDespacho({ preparacion }: { preparacion: PreparacionDespacho }) {
  const router = useRouter();
  const [cantidades, setCantidades] = useState<Cantidades>(() => inicial(preparacion.productos));
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  // Repetir el envío (doble clic, reintento) no duplica el despacho.
  const [idSolicitud] = useState(() => crypto.randomUUID());

  const pendientes = preparacion.productos.filter((p) => compararCantidades(p.pendiente, '0') > 0);
  const resumen = useMemo(
    () =>
      pendientes.map((producto) => {
        const total = totalDe(producto, cantidades);
        const excede = total !== null && compararCantidades(total, producto.pendiente) > 0;
        return { producto, total, excede };
      }),
    [pendientes, cantidades],
  );
  const lineas = pendientes.flatMap((producto) =>
    producto.lotes
      .filter((l) => !l.vencido)
      .map((l) => ({
        productoId: producto.productoId,
        loteId: l.loteId,
        cantidad: normalizarCantidad((cantidades[l.loteId] ?? '').trim()),
      }))
      .filter((l) => l.cantidad !== '' && /[1-9]/.test(l.cantidad)),
  );
  const invalido = resumen.some((r) => r.total === null || r.excede) || lineas.length === 0;
  const parcial = resumen.some(
    (r) => r.total !== null && compararCantidades(r.total, r.producto.pendiente) < 0,
  );

  const registrar = () => {
    setError(null);
    iniciar(async () => {
      const respuesta = await registrarDespacho({
        pedidoId: preparacion.pedido.id,
        idSolicitud,
        nota,
        lineas,
      });
      if (respuesta.tipo === 'exito' && respuesta.despachoId) {
        toast.success(respuesta.mensaje);
        router.push(`/despachos/${respuesta.despachoId}`);
      } else {
        setError(respuesta.mensaje);
      }
    });
  };

  if (pendientes.length === 0) {
    return <Aviso tipo="exito">Este pedido ya no tiene nada pendiente de despacho.</Aviso>;
  }

  return (
    <div className="space-y-6">
      {pendientes.map((producto) => {
        const fila = resumen.find((r) => r.producto.productoId === producto.productoId);
        return (
          <Seccion
            key={producto.productoId}
            titulo={`${producto.codigo} · ${producto.descripcion}`}
            descripcion={`Pedido ${formatearCantidad(producto.pedido)} ${producto.unidad} · despachado ${formatearCantidad(producto.despachado)} ${producto.unidad} · falta ${formatearCantidad(producto.pendiente)} ${producto.unidad}`}
          >
            {producto.lotes.length === 0 ? (
              <Aviso tipo="error">
                No hay stock de este producto en {preparacion.almacen.nombre}.
              </Aviso>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lote</TableHead>
                    <TableHead>Vence</TableHead>
                    <TableHead className="text-right">En stock</TableHead>
                    <TableHead className="w-40 text-right">Sale</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {producto.lotes.map((lote) => (
                    <TableRow key={lote.loteId}>
                      <TableCell className="font-medium">{lote.lote}</TableCell>
                      <TableCell>
                        {fecha(lote.vencimiento)}
                        {lote.vencido && (
                          <Badge variant="outline" className="ml-2 text-destructive">
                            Vencido
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatearCantidad(lote.cantidad)} {producto.unidad}
                      </TableCell>
                      <TableCell className="text-right">
                        {lote.vencido ? (
                          <span className="text-sm text-muted-foreground">Solo por ajuste</span>
                        ) : (
                          <Input
                            inputMode="decimal"
                            aria-label={`Sale del lote ${lote.lote} (${producto.unidad})`}
                            className="text-right tabular-nums"
                            value={cantidades[lote.loteId] ?? ''}
                            onChange={(evento) => {
                              setCantidades((previas) => ({
                                ...previas,
                                [lote.loteId]: evento.target.value,
                              }));
                            }}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <p
              className={`mt-2 text-right text-sm tabular-nums ${fila?.excede || fila?.total === null ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
            >
              {fila?.total === null
                ? 'Revisa las cantidades: usa números con punto decimal'
                : `Sale ${formatearCantidad(fila?.total ?? '0')} de ${formatearCantidad(producto.pendiente)} ${producto.unidad}` +
                  (fila?.excede ? ' · es más de lo que falta' : '')}
            </p>
            {compararCantidades(producto.faltante, '0') > 0 && (
              <Aviso tipo="error">
                Los lotes no vencidos no cubren {formatearCantidad(producto.faltante)}{' '}
                {producto.unidad}: puedes despachar lo que hay y el resto queda reservado.
              </Aviso>
            )}
          </Seccion>
        );
      })}
      <div className="max-w-xl space-y-2">
        <Label htmlFor="nota-despacho">Nota (opcional)</Label>
        <Textarea
          id="nota-despacho"
          maxLength={300}
          value={nota}
          onChange={(evento) => {
            setNota(evento.target.value);
          }}
        />
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap gap-2">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={ocupado || invalido}>
              <Truck />
              Registrar despacho
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                ¿Registrar el despacho de {preparacion.pedido.numero}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                El stock sale de {preparacion.almacen.nombre} y queda en el kardex. No se puede
                deshacer.
                {parcial ? ' Es un despacho parcial: lo que falta sigue reservado.' : ''}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <Button disabled={ocupado} onClick={registrar}>
                Sí, despachar
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button variant="ghost" asChild>
          <Link href={`/pedidos/${preparacion.pedido.id}`}>Cancelar</Link>
        </Button>
      </div>
    </div>
  );
}
