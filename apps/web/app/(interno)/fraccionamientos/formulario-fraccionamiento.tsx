'use client';

import {
  cuentasFraccionamiento,
  datosFraccionamientoSchema,
  diaEnLima,
  estaVencido,
  formatearCantidad,
  normalizarCantidad,
  ordenarPorIngreso,
  type Almacen,
  type LoteDisponible,
  type Producto,
  type ProductoResumen,
} from '@lotiva/shared';
import { LoaderCircle, Scissors, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  buscarProductosParaProforma,
  crearFraccionamiento,
  pedirLotesDisponibles,
  pedirPresentaciones,
} from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';
import { esCantidad } from '../ajustes/lotes-salida';
import { Buscador } from '../proformas/buscador';

type Presentacion = Producto['presentaciones'][number];

interface Carga {
  lotes: LoteDisponible[];
  presentaciones: Presentacion[];
}

const ENTERO = /^\d{1,7}$/;

/**
 * Nuevo fraccionamiento (ejemplo aprobado 5): un lote de un producto en un almacén, la
 * presentación de los envases, cuántos se armaron y la merma. Muestra cómo queda el lote;
 * la API revisa el stock.
 */
export function FormularioFraccionamiento({ almacenes }: { almacenes: Almacen[] }) {
  const router = useRouter();
  // Se genera una vez: si el envío se repite (doble clic, red lenta), no se duplica.
  const [idSolicitud] = useState(() => crypto.randomUUID());
  const [almacenId, setAlmacenId] = useState(almacenes[0]?.id ?? '');
  const [producto, setProducto] = useState<ProductoResumen | null>(null);
  const [carga, setCarga] = useState<Carga | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [lote, setLote] = useState('');
  const [presentacionId, setPresentacionId] = useState('');
  const [envases, setEnvases] = useState('');
  const [merma, setMerma] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const hoy = diaEnLima(new Date());
  const almacen = almacenes.find((a) => a.id === almacenId);

  /** Carga los lotes con stock y las presentaciones; propone el lote que entró primero. */
  const cargar = (elegido: ProductoResumen, enAlmacen: string) => {
    setProducto(elegido);
    setCarga(null);
    setErrorCarga(null);
    setLote('');
    setPresentacionId('');
    void Promise.all([
      pedirLotesDisponibles({ almacenId: enAlmacen, productoId: elegido.id }),
      pedirPresentaciones(elegido.id),
    ])
      .then(([lotes, presentaciones]) => {
        if (lotes.tipo === 'error') throw new Error(lotes.mensaje);
        if (presentaciones.tipo === 'error') throw new Error(presentaciones.mensaje);
        const ordenados = ordenarPorIngreso(lotes.lotes);
        setCarga({ lotes: ordenados, presentaciones: presentaciones.presentaciones });
        setLote(ordenados.find((l) => !estaVencido(l.vencimiento, hoy))?.lote ?? '');
        setPresentacionId(presentaciones.presentaciones[0]?.id ?? '');
      })
      .catch((causa: unknown) => {
        setErrorCarga(causa instanceof Error ? causa.message : 'No se pudo cargar el producto');
      });
  };

  const elegido = carga?.lotes.find((l) => l.lote === lote);
  const presentacion = carga?.presentaciones.find((p) => p.id === presentacionId);
  const mermaNormal = merma.trim() === '' ? '0' : normalizarCantidad(merma);
  const cuentas =
    elegido && presentacion && ENTERO.test(envases.trim()) && esCantidad(mermaNormal)
      ? cuentasFraccionamiento({
          stock: elegido.cantidad,
          contenido: presentacion.cantidadBase,
          envases: Number(envases.trim()),
          merma: mermaNormal,
        })
      : null;

  const datos = () => ({
    almacenId,
    productoId: producto?.id ?? '',
    lote,
    presentacionId,
    envases: envases.trim(),
    merma,
    idSolicitud,
    nota,
  });

  const revisar = () => {
    if (!producto) {
      setError('Elige el producto');
      return;
    }
    const validacion = datosFraccionamientoSchema.safeParse(datos());
    if (!validacion.success) {
      setError(validacion.error.issues[0]?.message ?? 'Revisa los datos');
      return;
    }
    setError(null);
    setConfirmar(true);
  };

  const registrar = () => {
    iniciar(async () => {
      const respuesta = await crearFraccionamiento(datos());
      if (respuesta.tipo === 'error' || !respuesta.fraccionamientoId) {
        setConfirmar(false);
        setError(respuesta.mensaje);
        return;
      }
      toast.success(respuesta.mensaje);
      router.push(`/fraccionamientos/${respuesta.fraccionamientoId}`);
    });
  };

  const u = producto?.unidadBase ?? '';
  const cantidad = (valor: string) => `${formatearCantidad(valor)} ${u}`;

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label="Nuevo fraccionamiento"
      onSubmit={(evento) => {
        evento.preventDefault();
        revisar();
      }}
      onKeyDown={(evento) => {
        // Enter en un campo no registra: solo el botón.
        if (evento.key === 'Enter' && evento.target instanceof HTMLInputElement) {
          evento.preventDefault();
        }
      }}
    >
      {error && <Aviso tipo="error">{error}</Aviso>}

      <Seccion titulo="Producto y lote">
        <div className="grid gap-4">
          <div className="grid max-w-md gap-2">
            <Label htmlFor="fraccionamiento-almacen">Almacén</Label>
            <Select
              value={almacenId}
              onValueChange={(valor) => {
                setAlmacenId(valor);
                if (producto) cargar(producto, valor);
              }}
            >
              <SelectTrigger id="fraccionamiento-almacen" className="w-full">
                <SelectValue placeholder="Elige el almacén" />
              </SelectTrigger>
              <SelectContent>
                {almacenes.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {producto ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <p>
                <span className="font-medium tabular-nums">{producto.codigo}</span>{' '}
                {producto.nombre} <span className="text-muted-foreground">({u})</span>
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setProducto(null);
                  setCarga(null);
                }}
              >
                <Trash2 />
                Cambiar producto
              </Button>
            </div>
          ) : (
            <Buscador
              id="fraccionamiento-producto"
              etiqueta="Producto"
              placeholder="Escribe el código o el nombre"
              buscar={buscarProductosParaProforma}
              elegir={(p) => {
                cargar(p, almacenId);
              }}
              deshabilitado={!almacenId}
              ayuda="Flechas para moverte, Enter para elegir."
              mostrar={(p) => (
                <>
                  <span className="tabular-nums text-muted-foreground">{p.codigo}</span>{' '}
                  <span className="font-medium">{p.nombre}</span>{' '}
                  <span className="text-muted-foreground">({p.unidadBase})</span>
                </>
              )}
            />
          )}

          {producto && errorCarga && <Aviso tipo="error">{errorCarga}</Aviso>}
          {producto && !carga && !errorCarga && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" /> Cargando lotes y presentaciones…
            </p>
          )}
          {producto && carga && carga.lotes.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {producto.codigo} no tiene stock en {almacen?.nombre ?? 'este almacén'}.
            </p>
          )}
          {producto && carga && carga.presentaciones.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {producto.codigo} no tiene presentaciones.{' '}
              <Link className="underline" href={`/productos/${producto.id}`}>
                Agrégalas en el producto
              </Link>
              .
            </p>
          )}
          {producto && carga && carga.lotes.length > 0 && carga.presentaciones.length > 0 && (
            <div className="grid items-start gap-4 md:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="fraccionamiento-lote">Lote</Label>
                <Select value={lote} onValueChange={setLote}>
                  <SelectTrigger id="fraccionamiento-lote" className="w-full">
                    <SelectValue placeholder="Elige el lote" />
                  </SelectTrigger>
                  <SelectContent>
                    {carga.lotes.map((l) => {
                      const vencido = estaVencido(l.vencimiento, hoy);
                      return (
                        <SelectItem key={l.lote} value={l.lote} disabled={vencido}>
                          {l.lote}: {cantidad(l.cantidad)}
                          {l.vencimiento
                            ? ` · vence ${l.vencimiento.split('-').reverse().join('/')}`
                            : ''}
                          {vencido ? ' (vencido)' : ''}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-sm text-muted-foreground">
                  Se propone el que entró primero. Un lote vencido no se fracciona.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="fraccionamiento-presentacion">Presentación</Label>
                <Select value={presentacionId} onValueChange={setPresentacionId}>
                  <SelectTrigger id="fraccionamiento-presentacion" className="w-full">
                    <SelectValue placeholder="Elige la presentación" />
                  </SelectTrigger>
                  <SelectContent>
                    {carga.presentaciones.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nombre} ({cantidad(p.cantidadBase)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </div>
      </Seccion>

      <Seccion
        titulo="Envases y merma"
        descripcion="El stock sigue en el mismo lote y en la unidad del producto: solo sale la merma, al costo promedio."
      >
        <div className="grid items-start gap-x-4 md:grid-cols-3">
          <Campo
            etiqueta="Envases armados"
            inputMode="numeric"
            className="text-right tabular-nums"
            value={envases}
            onChange={(evento) => {
              setEnvases(evento.target.value);
            }}
          />
          <Campo
            etiqueta={`Merma${u ? ` (${u})` : ''}`}
            inputMode="decimal"
            placeholder="0"
            className="text-right tabular-nums"
            value={merma}
            onChange={(evento) => {
              setMerma(evento.target.value);
            }}
          />
          <Campo
            etiqueta="Nota (opcional)"
            value={nota}
            maxLength={300}
            onChange={(evento) => {
              setNota(evento.target.value);
            }}
          />
        </div>
        {cuentas && elegido && (
          <p role="status" className={cuentas.alcanza ? 'text-sm' : 'text-sm text-destructive'}>
            {cuentas.alcanza
              ? `El lote ${elegido.lote} queda con ${cantidad(cuentas.queda)}: ${cantidad(cuentas.enEnvases)} en envases y ${cantidad(cuentas.aGranel)} a granel.`
              : `No alcanza: envases y merma suman ${cantidad(cuentas.usado)} y el lote ${elegido.lote} tiene ${cantidad(elegido.cantidad)}.`}
          </p>
        )}
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={ocupado || !cuentas?.alcanza}>
          <Scissors />
          Registrar fraccionamiento
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push('/fraccionamientos');
          }}
        >
          Cancelar
        </Button>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Registrar el fraccionamiento?</AlertDialogTitle>
            <AlertDialogDescription>
              {cuentas && elegido && presentacion
                ? `${envases.trim()} ${presentacion.nombre} del lote ${elegido.lote}. ` +
                  `Sale ${cantidad(mermaNormal)} de merma y el lote queda con ${cantidad(cuentas.queda)}. `
                : ''}
              No se puede deshacer: un error se corrige con un ajuste.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado}>Revisar</AlertDialogCancel>
            <Button disabled={ocupado} onClick={registrar}>
              Sí, registrar
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
