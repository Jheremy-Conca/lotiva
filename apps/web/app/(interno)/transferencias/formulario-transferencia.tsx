'use client';

import {
  datosTransferenciaSchema,
  diaEnLima,
  type Almacen,
  type ProductoResumen,
} from '@lotiva/shared';
import { ArrowLeftRight, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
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
  crearTransferencia,
  pedirLotesDisponibles,
} from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';
import { LotesSalida, proponerSalida, salidas, type BloqueSalida } from '../ajustes/lotes-salida';
import { Buscador } from '../proformas/buscador';

/**
 * Nueva transferencia: almacén de origen y de destino y, por producto, cuánto pasa. Se
 * proponen los lotes del origen que entraron primero (sin vencidos) y la persona puede
 * cambiar lo que pasa de cada uno. La API revisa el stock.
 */
export function FormularioTransferencia({ almacenes }: { almacenes: Almacen[] }) {
  const router = useRouter();
  // Se genera una vez: si el envío se repite (doble clic, red lenta), no se duplica.
  const [idSolicitud] = useState(() => crypto.randomUUID());
  const [origenId, setOrigenId] = useState(almacenes[0]?.id ?? '');
  const [destinoId, setDestinoId] = useState(almacenes[1]?.id ?? '');
  const [nota, setNota] = useState('');
  const [bloques, setBloques] = useState<BloqueSalida[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const buscador = useRef<HTMLInputElement>(null);
  const hoy = diaEnLima(new Date());
  const origen = almacenes.find((a) => a.id === origenId);
  const destino = almacenes.find((a) => a.id === destinoId);

  const cambiarBloque = (clave: string, cambio: (b: BloqueSalida) => BloqueSalida) => {
    setBloques((actuales) => actuales.map((b) => (b.clave === clave ? cambio(b) : b)));
  };

  const cargarLotes = (clave: string, productoId: string, enAlmacen: string) => {
    void pedirLotesDisponibles({ almacenId: enAlmacen, productoId })
      .catch(() => ({ tipo: 'error', mensaje: 'No se pudo cargar los lotes' }) as const)
      .then((respuesta) => {
        cambiarBloque(clave, (b) =>
          respuesta.tipo === 'error'
            ? { ...b, errorLotes: respuesta.mensaje }
            : { ...b, lotes: respuesta.lotes, errorLotes: null },
        );
      });
  };

  const agregarProducto = (producto: ProductoResumen) => {
    const clave = crypto.randomUUID();
    setBloques((actuales) => [
      ...actuales,
      {
        clave,
        productoId: producto.id,
        codigo: producto.codigo,
        nombre: producto.nombre,
        unidad: producto.unidadBase,
        total: '',
        lotes: null,
        errorLotes: null,
        sacar: {},
      },
    ]);
    if (origenId) cargarLotes(clave, producto.id, origenId);
  };

  const datos = () => ({
    origenId,
    destinoId,
    idSolicitud,
    nota,
    lineas: bloques.flatMap((b) =>
      salidas(b).map((s) => ({ productoId: b.productoId, cantidad: s.cantidad, lote: s.lote })),
    ),
  });

  const revisar = () => {
    const sinLotes = bloques.find((b) => salidas(b).length === 0);
    if (sinLotes) {
      setError(`Escribe cuánto pasa de ${sinLotes.codigo}, o quítalo`);
      return;
    }
    const validacion = datosTransferenciaSchema.safeParse(datos());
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
      const respuesta = await crearTransferencia(datos());
      if (respuesta.tipo === 'error' || !respuesta.transferenciaId) {
        setConfirmar(false);
        setError(respuesta.mensaje);
        return;
      }
      toast.success(respuesta.mensaje);
      router.push(`/transferencias/${respuesta.transferenciaId}`);
    });
  };

  // Número de línea que verá la API, para entender sus mensajes ("Línea 2: …").
  const numeros = new Map<string, number>();
  for (const b of bloques) {
    for (const s of salidas(b)) numeros.set(`${b.clave}:${s.lote}`, numeros.size + 1);
  }
  const totalLineas = numeros.size;

  const elegirAlmacen = (
    id: string,
    etiqueta: string,
    valor: string,
    cambiar: (valor: string) => void,
  ) => (
    <div className="mb-4 grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      <Select value={valor} onValueChange={cambiar}>
        <SelectTrigger id={id} className="w-full">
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
  );

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label="Nueva transferencia"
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

      <Seccion titulo="Almacenes">
        <div className="grid items-start gap-x-4 md:grid-cols-2">
          {elegirAlmacen('transferencia-origen', 'Desde', origenId, (valor) => {
            // Los lotes son los del origen: al cambiarlo, se quitan los productos.
            if (valor !== origenId && bloques.length > 0) {
              setBloques([]);
              toast.info('Se quitaron los productos: vuelve a agregarlos.');
            }
            setOrigenId(valor);
          })}
          {elegirAlmacen('transferencia-destino', 'Hacia', destinoId, setDestinoId)}
          <Campo
            etiqueta="Nota (opcional)"
            className="md:col-span-2"
            placeholder="Por ejemplo, reposición de la tienda"
            value={nota}
            maxLength={300}
            onChange={(evento) => {
              setNota(evento.target.value);
            }}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Cada lote pasa con su código y vencimiento. El costo promedio no cambia.
        </p>
      </Seccion>

      <Seccion
        titulo="Lo que pasa"
        descripcion="Escribe cuánto pasa: se propone el lote que entró primero al almacén de origen. Puedes cambiarlo."
      >
        <div className="grid gap-6">
          {bloques.map((bloque) => (
            <div key={bloque.clave} className="grid gap-3 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p>
                  <span className="font-medium tabular-nums">{bloque.codigo}</span> {bloque.nombre}{' '}
                  <span className="text-muted-foreground">({bloque.unidad})</span>
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setBloques((actuales) => actuales.filter((b) => b.clave !== bloque.clave));
                  }}
                >
                  <Trash2 />
                  Quitar {bloque.codigo}
                </Button>
              </div>
              <LotesSalida
                bloque={bloque}
                hoy={hoy}
                almacen={origen?.nombre ?? ''}
                numerar={(lote) => numeros.get(`${bloque.clave}:${lote}`) ?? null}
                cambiarTotal={(total) => {
                  cambiarBloque(bloque.clave, (b) => proponerSalida(b, total, hoy));
                }}
                cambiarLote={(lote, cantidad) => {
                  cambiarBloque(bloque.clave, (b) => ({
                    ...b,
                    sacar: { ...b.sacar, [lote]: cantidad },
                  }));
                }}
              />
            </div>
          ))}
          <Buscador
            id="transferencia-producto"
            ref={buscador}
            etiqueta="Agregar producto"
            placeholder="Escribe el código o el nombre"
            buscar={buscarProductosParaProforma}
            elegir={agregarProducto}
            deshabilitado={!origenId}
            ayuda="Flechas para moverte, Enter para agregar."
            mostrar={(p) => (
              <>
                <span className="tabular-nums text-muted-foreground">{p.codigo}</span>{' '}
                <span className="font-medium">{p.nombre}</span>{' '}
                <span className="text-muted-foreground">({p.unidadBase})</span>
              </>
            )}
          />
        </div>
      </Seccion>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={ocupado || bloques.length === 0}>
          <ArrowLeftRight />
          Registrar transferencia
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push('/transferencias');
          }}
        >
          Cancelar
        </Button>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Registrar la transferencia?</AlertDialogTitle>
            <AlertDialogDescription>
              {totalLineas} {totalLineas === 1 ? 'lote pasa' : 'lotes pasan'} de{' '}
              {origen?.nombre ?? 'el origen'} a {destino?.nombre ?? 'el destino'} y queda en el
              kardex. No se puede deshacer: un error se corrige con otra transferencia de vuelta.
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
