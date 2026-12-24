'use client';

import {
  ETIQUETAS_TIPOS_AJUSTE,
  TIPOS_AJUSTE,
  datosAjusteSchema,
  diaEnLima,
  esEntrada,
  type Almacen,
  type ProductoResumen,
  type TipoAjuste,
  type Unidad,
} from '@lotiva/shared';
import { ClipboardPen, Plus, Trash2 } from 'lucide-react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { crearAjuste, pedirLotesDisponibles, buscarProductosParaProforma } from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';
import { Buscador } from '../proformas/buscador';
import { LotesSalida, proponerSalida, salidas, type BloqueSalida } from './lotes-salida';

/** Un lote que entra: cantidad, código, vencimiento y costo (si se ven costos). */
interface FilaEntrada {
  clave: string;
  cantidad: string;
  lote: string;
  vencimiento: string;
  costo: string;
}

interface Bloque extends BloqueSalida {
  /** Entradas: uno o varios lotes. */
  filas: FilaEntrada[];
}

const filaVacia = (): FilaEntrada => ({
  clave: crypto.randomUUID(),
  cantidad: '',
  lote: '',
  vencimiento: '',
  costo: '',
});

/**
 * Nuevo ajuste de stock. Entradas (inventario inicial o entrada): por producto, uno o
 * varios lotes con cantidad, vencimiento y costo. Salidas (salida o merma): por producto,
 * la cantidad total; el sistema propone los lotes (primero en entrar, primero en salir,
 * sin vencidos) y la persona puede cambiar lo que sale de cada uno. La API revisa todo.
 */
export function FormularioAjuste({
  almacenes,
  verCostos,
}: {
  /** Almacenes activos. */
  almacenes: Almacen[];
  verCostos: boolean;
}) {
  const router = useRouter();
  // Se genera una vez: si el envío se repite (doble clic, red lenta), no se duplica.
  const [idSolicitud] = useState(() => crypto.randomUUID());
  const [tipo, setTipo] = useState<TipoAjuste>('inventario_inicial');
  const [almacenId, setAlmacenId] = useState(almacenes[0]?.id ?? '');
  const [motivo, setMotivo] = useState('');
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, iniciar] = useTransition();
  const buscador = useRef<HTMLInputElement>(null);
  const hoy = diaEnLima(new Date());
  const entrada = esEntrada(tipo);
  const almacen = almacenes.find((a) => a.id === almacenId);

  const cambiarBloque = (clave: string, cambio: (b: Bloque) => Bloque) => {
    setBloques((actuales) => actuales.map((b) => (b.clave === clave ? cambio(b) : b)));
  };

  /** Pide los lotes con stock del producto en el almacén elegido. */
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

  /** Cambiar de entrada a salida, o de almacén, quita los productos: sus lotes cambian. */
  const reiniciarSiCambia = (mantiene: boolean) => {
    if (bloques.length > 0 && !mantiene) {
      setBloques([]);
      toast.info('Se quitaron los productos: vuelve a agregarlos.');
    }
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
        filas: [filaVacia()],
        total: '',
        lotes: entrada ? [] : null,
        errorLotes: null,
        sacar: {},
      },
    ]);
    if (!entrada && almacenId) cargarLotes(clave, producto.id, almacenId);
  };

  const datos = () => ({
    tipo,
    almacenId,
    idSolicitud,
    motivo,
    lineas: bloques.flatMap((b) =>
      entrada
        ? b.filas.map((f) => ({
            productoId: b.productoId,
            cantidad: f.cantidad,
            lote: f.lote,
            vencimiento: f.vencimiento,
            costoUnitario: verCostos ? f.costo : '',
          }))
        : salidas(b).map((s) => ({
            productoId: b.productoId,
            cantidad: s.cantidad,
            lote: s.lote,
            vencimiento: '',
            costoUnitario: '',
          })),
    ),
  });

  const revisar = () => {
    const sinLotes = entrada ? undefined : bloques.find((b) => salidas(b).length === 0);
    if (sinLotes) {
      setError(`Escribe cuánto sale de ${sinLotes.codigo}, o quítalo`);
      return;
    }
    const validacion = datosAjusteSchema.safeParse(datos());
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
      const respuesta = await crearAjuste(datos());
      if (respuesta.tipo === 'error' || !respuesta.ajusteId) {
        setConfirmar(false);
        setError(respuesta.mensaje);
        return;
      }
      toast.success(respuesta.mensaje);
      router.push(`/ajustes/${respuesta.ajusteId}`);
    });
  };

  // Número de línea que verá la API, para entender sus mensajes ("Línea 2: …").
  const numeros = new Map<string, number>();
  for (const b of bloques) {
    for (const clave of entrada ? b.filas.map((f) => f.clave) : salidas(b).map((x) => x.lote)) {
      numeros.set(`${b.clave}:${clave}`, numeros.size + 1);
    }
  }
  const totalLineas = numeros.size;

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label="Nuevo ajuste"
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

      <Seccion titulo="Tipo y motivo">
        <div className="grid items-start gap-x-4 md:grid-cols-2">
          <div className="mb-4 grid gap-2">
            <Label htmlFor="ajuste-tipo">Tipo de ajuste</Label>
            <Select
              value={tipo}
              onValueChange={(valor) => {
                const nuevo = valor as TipoAjuste;
                reiniciarSiCambia(esEntrada(nuevo) === entrada);
                setTipo(nuevo);
              }}
            >
              <SelectTrigger id="ajuste-tipo" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIPOS_AJUSTE.map((t) => (
                  <SelectItem key={t} value={t}>
                    {ETIQUETAS_TIPOS_AJUSTE[t]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="mb-4 grid gap-2">
            <Label htmlFor="ajuste-almacen">Almacén</Label>
            <Select
              value={almacenId}
              onValueChange={(valor) => {
                reiniciarSiCambia(valor === almacenId);
                setAlmacenId(valor);
              }}
            >
              <SelectTrigger id="ajuste-almacen" className="w-full">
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
          <Campo
            etiqueta="Motivo"
            className="md:col-span-2"
            placeholder={
              entrada ? 'Por ejemplo, conteo de inicio' : 'Por ejemplo, envase roto en almacén'
            }
            value={motivo}
            maxLength={300}
            onChange={(evento) => {
              setMotivo(evento.target.value);
            }}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {entrada
            ? verCostos
              ? 'Las entradas recalculan el costo promedio. Sin costo, entran al costo promedio actual.'
              : 'Las entradas entran al costo promedio actual del producto.'
            : 'Las salidas se costean al costo promedio y no lo cambian. Un lote vencido solo sale si lo eliges.'}
        </p>
      </Seccion>

      <Seccion
        titulo={entrada ? 'Lo que entra' : 'Lo que sale'}
        descripcion={
          entrada
            ? 'Cantidades en la unidad de cada producto. Agrega una fila por lote.'
            : 'Escribe cuánto sale: se propone el lote que entró primero. Puedes cambiarlo.'
        }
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
              {entrada ? (
                <>
                  {bloque.filas.map((fila) => {
                    return (
                      <FilaLoteEntrada
                        key={fila.clave}
                        numero={numeros.get(`${bloque.clave}:${fila.clave}`) ?? 0}
                        fila={fila}
                        unidad={bloque.unidad}
                        codigo={bloque.codigo}
                        verCostos={verCostos}
                        cambiar={(cambio) => {
                          cambiarBloque(bloque.clave, (b) => ({
                            ...b,
                            filas: b.filas.map((f) =>
                              f.clave === fila.clave ? { ...f, ...cambio } : f,
                            ),
                          }));
                        }}
                        quitar={
                          bloque.filas.length > 1
                            ? () => {
                                cambiarBloque(bloque.clave, (b) => ({
                                  ...b,
                                  filas: b.filas.filter((f) => f.clave !== fila.clave),
                                }));
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        cambiarBloque(bloque.clave, (b) => ({
                          ...b,
                          filas: [...b.filas, filaVacia()],
                        }));
                      }}
                    >
                      <Plus />
                      Otro lote de {bloque.codigo}
                    </Button>
                  </div>
                </>
              ) : (
                <LotesSalida
                  bloque={bloque}
                  hoy={hoy}
                  almacen={almacen?.nombre ?? ''}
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
              )}
            </div>
          ))}
          <Buscador
            id="ajuste-producto"
            ref={buscador}
            etiqueta="Agregar producto"
            placeholder="Escribe el código o el nombre"
            buscar={buscarProductosParaProforma}
            elegir={agregarProducto}
            deshabilitado={!almacenId}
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
          <ClipboardPen />
          Registrar ajuste
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push('/ajustes');
          }}
        >
          Cancelar
        </Button>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Registrar {ETIQUETAS_TIPOS_AJUSTE[tipo].toLowerCase()}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El stock de {totalLineas} {totalLineas === 1 ? 'lote' : 'lotes'}{' '}
              {entrada ? 'sube' : 'baja'} en {almacen?.nombre ?? 'el almacén'} y queda en el kardex.
              No se puede deshacer: un error se corrige con otro ajuste.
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

function FilaLoteEntrada({
  numero,
  fila,
  unidad,
  codigo,
  verCostos,
  cambiar,
  quitar,
}: {
  numero: number;
  fila: FilaEntrada;
  unidad: Unidad;
  codigo: string;
  verCostos: boolean;
  cambiar: (cambio: Partial<FilaEntrada>) => void;
  quitar: (() => void) | undefined;
}) {
  const id = `ajuste-${fila.clave}`;
  return (
    <fieldset
      className={
        verCostos
          ? 'grid items-end gap-3 sm:grid-cols-[3rem_9rem_1fr_10rem_9rem_auto]'
          : 'grid items-end gap-3 sm:grid-cols-[3rem_9rem_1fr_10rem_auto]'
      }
    >
      <legend className="sr-only">
        Línea {numero}: {codigo}
      </legend>
      <span className="pb-2 text-sm text-muted-foreground tabular-nums">{numero}</span>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-cantidad`}>Cantidad ({unidad})</Label>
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
      {verCostos && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-costo`}>Costo S/ por {unidad}</Label>
          <Input
            id={`${id}-costo`}
            inputMode="decimal"
            placeholder="Promedio"
            className="text-right tabular-nums"
            value={fila.costo}
            onChange={(evento) => {
              cambiar({ costo: evento.target.value });
            }}
          />
        </div>
      )}
      {quitar ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Quitar línea ${String(numero)}`}
          onClick={quitar}
        >
          <Trash2 />
        </Button>
      ) : (
        <span />
      )}
    </fieldset>
  );
}
