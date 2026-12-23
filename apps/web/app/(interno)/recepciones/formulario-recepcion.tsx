'use client';

import {
  compararCantidades,
  datosRecepcionSchema,
  formatearCantidad,
  normalizarCantidad,
  restarCantidades,
  sumarCantidades,
  type OrdenPorRecibir,
} from '@lotiva/shared';
import { PackageCheck, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { crearRecepcion } from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';

type LineaOrden = OrdenPorRecibir['lineas'][number];

interface Fila {
  /** Solo para la pantalla. */
  clave: string;
  lineaOrdenId: string;
  cantidad: string;
  lote: string;
  vencimiento: string;
}

const pendiente = (linea: LineaOrden) => restarCantidades(linea.cantidad, linea.cantidadRecibida);
const hayPendiente = (linea: LineaOrden) => compararCantidades(pendiente(linea), '0') > 0;

/** Suma lo escrito en las filas de una línea; lo que no es número se ignora. */
function sumaEscrita(filas: Fila[], lineaOrdenId: string): string {
  return filas
    .filter((f) => f.lineaOrdenId === lineaOrdenId)
    .map((f) => normalizarCantidad(f.cantidad))
    .filter((c) => /^\d{1,12}(\.\d{1,6})?$/.test(c))
    .reduce((suma, c) => sumarCantidades(suma, c), '0');
}

/**
 * Lo que llegó de una orden: documento del proveedor y, por cada producto, uno o
 * varios lotes con su cantidad y vencimiento. La API revisa todo otra vez.
 */
export function FormularioRecepcion({
  orden,
  pideTipoCambio,
}: {
  orden: OrdenPorRecibir;
  /** Solo quien ve costos cambia el tipo de cambio; si no, se usa el de la orden. */
  pideTipoCambio: boolean;
}) {
  const router = useRouter();
  // Se genera una vez: si el envío se repite (doble clic, red lenta), no se duplica.
  const [idSolicitud] = useState(() => crypto.randomUUID());
  const [documento, setDocumento] = useState({
    factura: '',
    guia: '',
    tipoCambio: orden.tipoCambio ?? '',
    notas: '',
  });
  const [filas, setFilas] = useState<Fila[]>(() =>
    orden.lineas.filter(hayPendiente).map((linea) => ({
      clave: crypto.randomUUID(),
      lineaOrdenId: linea.id,
      cantidad: pendiente(linea),
      lote: '',
      vencimiento: '',
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const cambiarFila = (clave: string, cambio: Partial<Fila>) => {
    setFilas((actuales) => actuales.map((f) => (f.clave === clave ? { ...f, ...cambio } : f)));
  };
  const agregarLote = (lineaOrdenId: string) => {
    setFilas((actuales) => {
      const ultima = actuales.map((f) => f.lineaOrdenId).lastIndexOf(lineaOrdenId);
      const nueva = {
        clave: crypto.randomUUID(),
        lineaOrdenId,
        cantidad: '',
        lote: '',
        vencimiento: '',
      };
      const posicion = ultima === -1 ? actuales.length : ultima + 1;
      return [...actuales.slice(0, posicion), nueva, ...actuales.slice(posicion)];
    });
  };
  const quitarFila = (clave: string) => {
    setFilas((actuales) => actuales.filter((f) => f.clave !== clave));
  };

  const datos = () => ({
    ordenId: orden.id,
    idSolicitud,
    factura: documento.factura,
    guia: documento.guia,
    tipoCambio: pideTipoCambio && orden.moneda === 'USD' ? documento.tipoCambio : '',
    notas: documento.notas,
    lineas: filas.map(({ lineaOrdenId, cantidad, lote, vencimiento }) => ({
      lineaOrdenId,
      cantidad,
      lote,
      vencimiento,
    })),
  });

  const revisar = () => {
    const validacion = datosRecepcionSchema.safeParse(datos());
    if (!validacion.success) {
      const problema = validacion.error.issues[0];
      const fila = problema?.path[0] === 'lineas' ? problema.path[1] : undefined;
      setError(
        typeof fila === 'number'
          ? `Línea ${String(fila + 1)}: ${problema?.message ?? ''}`
          : (problema?.message ?? 'Revisa los datos'),
      );
      return;
    }
    setError(null);
    setConfirmar(true);
  };

  const registrar = () => {
    iniciar(async () => {
      const respuesta = await crearRecepcion(datos());
      if (respuesta.tipo === 'error' || !respuesta.recepcionId) {
        setConfirmar(false);
        setError(respuesta.mensaje);
        return;
      }
      toast.success(respuesta.mensaje);
      router.push(`/recepciones/${respuesta.recepcionId}`);
    });
  };

  const lineasPendientes = orden.lineas.filter(hayPendiente);
  const completas = orden.lineas.filter((l) => !hayPendiente(l));

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label={`Recibir ${orden.numero}`}
      onSubmit={(evento) => {
        evento.preventDefault();
        revisar();
      }}
    >
      {error && <Aviso tipo="error">{error}</Aviso>}

      <Seccion titulo="Documento del proveedor">
        <div className="grid items-start gap-x-4 md:grid-cols-2">
          <Campo
            etiqueta="Factura"
            placeholder="Por ejemplo, F001-123"
            value={documento.factura}
            onChange={(evento) => {
              setDocumento({ ...documento, factura: evento.target.value });
            }}
          />
          <Campo
            etiqueta="Guía de remisión"
            placeholder="Por ejemplo, T001-456"
            value={documento.guia}
            onChange={(evento) => {
              setDocumento({ ...documento, guia: evento.target.value });
            }}
          />
          {orden.moneda === 'USD' && pideTipoCambio && (
            <Campo
              etiqueta="Tipo de cambio (soles por dólar)"
              inputMode="decimal"
              value={documento.tipoCambio}
              onChange={(evento) => {
                setDocumento({ ...documento, tipoCambio: evento.target.value });
              }}
            />
          )}
          <div className="mb-4 grid gap-2 md:col-span-2">
            <Label htmlFor="recepcion-notas">Notas (opcional)</Label>
            <Textarea
              id="recepcion-notas"
              rows={2}
              value={documento.notas}
              onChange={(evento) => {
                setDocumento({ ...documento, notas: evento.target.value });
              }}
            />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Escribe al menos la factura o la guía.
          {orden.moneda === 'USD' &&
            ' La orden es en dólares: el costo se guarda en soles con el tipo de cambio' +
              (pideTipoCambio ? ' que escribas.' : ' de la orden.')}
        </p>
      </Seccion>

      <Seccion
        titulo="Lo que llegó"
        descripcion="Si un producto llegó en varios lotes, agrega una fila por lote. Quita la fila de lo que no llegó."
      >
        <div className="grid gap-6">
          {lineasPendientes.map((linea) => {
            const falta = pendiente(linea);
            const escrita = sumaEscrita(filas, linea.id);
            const pasa = compararCantidades(escrita, falta) > 0;
            return (
              <div key={linea.id} className="grid gap-3 rounded-md border p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p>
                    <span className="font-medium tabular-nums">{linea.codigo}</span>{' '}
                    {linea.descripcion}
                  </p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    Pedido {formatearCantidad(linea.cantidad)} {linea.unidad} · recibido{' '}
                    {formatearCantidad(linea.cantidadRecibida)} · falta{' '}
                    <span className="font-medium text-foreground">
                      {formatearCantidad(falta)} {linea.unidad}
                    </span>
                  </p>
                </div>
                {filas.map((fila, indice) =>
                  fila.lineaOrdenId !== linea.id ? null : (
                    <FilaLote
                      key={fila.clave}
                      numero={indice + 1}
                      fila={fila}
                      linea={linea}
                      cambiar={(cambio) => {
                        cambiarFila(fila.clave, cambio);
                      }}
                      quitar={() => {
                        quitarFila(fila.clave);
                      }}
                    />
                  ),
                )}
                {pasa && (
                  <p className="text-sm text-destructive">
                    Suman {formatearCantidad(escrita)} {linea.unidad}: solo faltan{' '}
                    {formatearCantidad(falta)} {linea.unidad}.
                  </p>
                )}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      agregarLote(linea.id);
                    }}
                  >
                    <Plus />
                    Otro lote de {linea.codigo}
                  </Button>
                </div>
              </div>
            );
          })}
          {completas.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Ya recibido por completo: {completas.map((l) => l.codigo).join(', ')}.
            </p>
          )}
        </div>
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={ocupado || filas.length === 0}>
          <PackageCheck />
          Registrar recepción
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push('/recepciones/nueva');
          }}
        >
          Cancelar
        </Button>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Registrar la recepción de {orden.numero}?</AlertDialogTitle>
            <AlertDialogDescription>
              El stock de {filas.length} {filas.length === 1 ? 'lote sube' : 'lotes sube'} en{' '}
              {orden.almacen.nombre} y queda en el kardex. Si hay un error, se corrige anulando la
              recepción.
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

function FilaLote({
  numero,
  fila,
  linea,
  cambiar,
  quitar,
}: {
  numero: number;
  fila: Fila;
  linea: LineaOrden;
  cambiar: (cambio: Partial<Fila>) => void;
  quitar: () => void;
}) {
  const id = `recepcion-${fila.clave}`;
  return (
    <fieldset className="grid items-end gap-3 sm:grid-cols-[3rem_10rem_1fr_11rem_auto]">
      <legend className="sr-only">
        Línea {numero}: {linea.codigo}
      </legend>
      <span className="pb-2 text-sm text-muted-foreground tabular-nums">{numero}</span>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-cantidad`}>Cantidad ({linea.unidad})</Label>
        <Input
          id={`${id}-cantidad`}
          inputMode="decimal"
          className="text-right tabular-nums"
          value={fila.cantidad}
          onChange={(evento) => {
            cambiar({ cantidad: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-lote`}>Lote</Label>
        <Input
          id={`${id}-lote`}
          value={fila.lote}
          autoCapitalize="characters"
          onChange={(evento) => {
            cambiar({ lote: evento.target.value });
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-vence`}>Vence (opcional)</Label>
        <Input
          id={`${id}-vence`}
          type="date"
          value={fila.vencimiento}
          onChange={(evento) => {
            cambiar({ vencimiento: evento.target.value });
          }}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Quitar línea ${String(numero)}`}
        onClick={quitar}
      >
        <Trash2 />
      </Button>
    </fieldset>
  );
}
