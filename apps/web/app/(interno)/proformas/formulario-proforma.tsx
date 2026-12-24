'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_MONEDAS,
  ETIQUETAS_TIPOS_DOCUMENTO,
  MONEDAS,
  calcularProforma,
  cantidadSchema,
  compararCantidades,
  datosProformaSchema,
  descuentoSchema,
  formatearCantidad,
  formatearMonto,
  importeConDescuento,
  normalizarCantidad,
  precioSchema,
  superaTope,
  tieneDescuento,
  validarCantidadEnUnidad,
  type ClienteResumen,
  type DatosProforma,
  type Moneda,
  type PrecioSugerido,
  type ProductoResumen,
  type Proforma,
  type Unidad,
} from '@lotiva/shared';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type Resolver,
  type UseFormRegister,
} from 'react-hook-form';
import { toast } from 'sonner';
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
import { formatearDia } from '@/lib/formato';
import {
  buscarClientesParaProforma,
  buscarProductosParaProforma,
  crearProforma,
  editarProforma,
  pedirDisponible,
  pedirPrecioSugerido,
} from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';
import { Buscador } from './buscador';

/** Línea en pantalla: lo que se envía más los datos del producto para mostrarla. */
interface LineaFormulario {
  /** Solo para la pantalla: identifica la línea aunque cambie de posición. */
  clave: string;
  productoId: string;
  codigo: string;
  descripcion: string;
  unidad: Unidad;
  cantidad: string;
  precio: string;
  /** Porcentaje; vacío es sin descuento. */
  descuento: string;
  motivoDescuento: string;
  /** De dónde salió el precio propuesto, para mostrarlo debajo. */
  sugerencia: string | null;
}

interface ValoresFormulario {
  clienteId: string;
  moneda: Moneda;
  tipoCambio: string;
  diasVigencia: string;
  condicionPago: string;
  lineas: LineaFormulario[];
}

export interface ClienteElegido {
  id: string;
  nombre: string;
  documento: string;
}

// El esquema compartido ignora los datos que son solo de pantalla (código, descripción…).
const resolver = zodResolver(datosProformaSchema) as unknown as Resolver<
  ValoresFormulario,
  unknown,
  DatosProforma
>;

const campoLinea = <
  C extends 'cantidad' | 'precio' | 'descuento' | 'motivoDescuento' | 'sugerencia',
>(
  i: number,
  campo: C,
) => `lineas.${String(i)}.${campo}` as `lineas.${number}.${C}`;

function textoSugerencia(sugerido: PrecioSugerido): string {
  switch (sugerido.origen) {
    case 'ultima_proforma':
      return `Último precio a este cliente: ${sugerido.numero} del ${formatearDia(sugerido.fechaEmision)}`;
    case 'lista':
      return 'Precio de lista';
    case 'ninguno':
      return 'Sin precio anterior: escríbelo';
  }
}

function valoresIniciales(
  proforma: Proforma | undefined,
  configuracion: { diasVigencia: number },
  clienteInicial: ClienteElegido | undefined,
): ValoresFormulario {
  return {
    clienteId: proforma?.cliente.id ?? clienteInicial?.id ?? '',
    moneda: proforma?.moneda ?? 'PEN',
    tipoCambio: proforma?.tipoCambio ?? '',
    diasVigencia: String(proforma?.diasVigencia ?? configuracion.diasVigencia),
    condicionPago: proforma?.condicionPago ?? '',
    lineas: (proforma?.lineas ?? []).map((linea) => ({
      clave: crypto.randomUUID(),
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidad: linea.unidad,
      cantidad: normalizarCantidad(linea.cantidad),
      precio: normalizarCantidad(linea.precio),
      descuento: tieneDescuento(linea.descuento) ? normalizarCantidad(linea.descuento) : '',
      motivoDescuento: linea.motivoDescuento ?? '',
      sugerencia: null,
    })),
  };
}

/**
 * Crear o editar una proforma. Pensado para el teclado: buscar el producto, Enter,
 * cantidad, Enter, precio, Enter y de vuelta a buscar. Ctrl+Enter guarda.
 * Los totales se calculan con las mismas funciones que la API; la API recalcula al guardar.
 */
export function FormularioProforma({
  proforma,
  configuracion,
  clienteInicial,
  verStock = false,
  topeDescuento,
}: {
  proforma?: Proforma;
  configuracion: { tasaIgv: string; diasVigencia: number; condicionesPago: string[] };
  /** Tope de descuento de la empresa: sobre él, hace falta aprobación antes de emitir. */
  topeDescuento: string;
  /** Cliente ya elegido, por ejemplo al cotizar desde una solicitud. */
  clienteInicial?: ClienteElegido;
  /** Muestra el stock disponible de cada producto (quien tiene "inventario.ver"). */
  verStock?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [cliente, setCliente] = useState<ClienteElegido | null>(
    proforma
      ? {
          id: proforma.cliente.id,
          nombre: proforma.cliente.nombre,
          documento: `${proforma.cliente.tipoDocumento.toUpperCase()} ${proforma.cliente.numeroDocumento}`,
        }
      : (clienteInicial ?? null),
  );
  // Disponible por producto. Se pide al abrir y al agregar cada producto, no en cada tecla.
  const [disponible, setDisponible] = useState<Record<string, string>>({});
  const consultarStock = (productoIds: string[]) => {
    if (!verStock || productoIds.length === 0) return;
    void pedirDisponible(productoIds)
      .then((respuesta) => {
        if (respuesta) setDisponible((actual) => ({ ...actual, ...respuesta }));
      })
      .catch(() => undefined);
  };
  const [revisarPrecios, setRevisarPrecios] = useState(false);
  const buscadorProducto = useRef<HTMLInputElement>(null);
  const buscadorCliente = useRef<HTMLInputElement>(null);
  // Una proforma guardada conserva su tasa; una nueva usa la de la configuración.
  const tasaIgv = proforma?.tasaIgv ?? configuracion.tasaIgv;

  const formulario = useForm<ValoresFormulario, unknown, DatosProforma>({
    resolver,
    defaultValues: valoresIniciales(proforma, configuracion, clienteInicial),
  });
  const { control, register, setValue, getValues, setFocus } = formulario;
  const { errors, isSubmitting } = formulario.formState;
  const lineas = useFieldArray({ control, name: 'lineas', keyName: 'idCampo' });
  const moneda = useWatch({ control, name: 'moneda' });

  useEffect(() => {
    consultarStock([...new Set((proforma?.lineas ?? []).map((l) => l.productoId))]);
    // Solo al abrir: los productos agregados después se consultan en agregarProducto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const avisarCambioDePrecios = () => {
    if (getValues('lineas').length > 0) setRevisarPrecios(true);
  };

  const elegirCliente = (elegido: ClienteResumen) => {
    if (elegido.id !== cliente?.id) avisarCambioDePrecios();
    setCliente({
      id: elegido.id,
      nombre: elegido.nombre,
      documento: `${ETIQUETAS_TIPOS_DOCUMENTO[elegido.tipoDocumento]} ${elegido.numeroDocumento}`,
    });
    setValue('clienteId', elegido.id, { shouldDirty: true, shouldValidate: true });
    // Siguiente paso: el primer producto.
    setTimeout(() => buscadorProducto.current?.focus(), 0);
  };

  const agregarProducto = (producto: ProductoResumen) => {
    const clave = crypto.randomUUID();
    if (!(producto.id in disponible)) consultarStock([producto.id]);
    lineas.append(
      {
        clave,
        productoId: producto.id,
        codigo: producto.codigo,
        descripcion: producto.nombre,
        unidad: producto.unidadBase,
        cantidad: '',
        precio: '',
        descuento: '',
        motivoDescuento: '',
        sugerencia: 'Buscando precio…',
      },
      { focusName: `lineas.${String(lineas.fields.length)}.cantidad` },
    );
    if (!cliente) return;
    void pedirPrecioSugerido({ clienteId: cliente.id, productoId: producto.id, moneda })
      .catch(() => null)
      .then((respuesta) => {
        // La línea pudo moverse o borrarse mientras llegaba la respuesta.
        const indice = getValues('lineas').findIndex((linea) => linea.clave === clave);
        if (indice < 0) return;
        if (!respuesta || respuesta.tipo === 'error') {
          setValue(campoLinea(indice, 'sugerencia'), 'No se pudo buscar el precio: escríbelo');
          return;
        }
        const { sugerido } = respuesta;
        setValue(campoLinea(indice, 'sugerencia'), textoSugerencia(sugerido));
        if (sugerido.origen !== 'ninguno' && getValues(campoLinea(indice, 'precio')) === '') {
          setValue(campoLinea(indice, 'precio'), normalizarCantidad(sugerido.precio), {
            shouldDirty: true,
            // Si ya intentó guardar, quita el error "Escribe el precio".
            shouldValidate: formulario.formState.isSubmitted,
          });
        }
      });
  };

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = proforma
      ? await editarProforma(proforma.id, datos)
      : await crearProforma(datos);
    if (respuesta.tipo === 'error' || !respuesta.proformaId) {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset(getValues());
    router.push(`/proformas/${respuesta.proformaId}`);
  });

  const errorLineas = errors.lineas?.message ?? errors.lineas?.root?.message;

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label={proforma ? `Editar proforma ${proforma.numero}` : 'Nueva proforma'}
      onSubmit={(evento) => void guardar(evento)}
      onKeyDown={(evento) => {
        if (evento.key !== 'Enter') return;
        if (evento.ctrlKey || evento.metaKey) {
          evento.preventDefault();
          void guardar();
        } else if (evento.target instanceof HTMLInputElement) {
          // Enter en un campo no guarda: solo Ctrl+Enter o el botón.
          evento.preventDefault();
        }
      }}
    >
      {error && <Aviso tipo="error">{error}</Aviso>}
      {proforma && proforma.estado !== 'borrador' && (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Al guardar, la proforma vuelve a <strong>Borrador</strong> y hay que emitirla de nuevo.
          Hasta entonces, su PDF lleva marca de agua.
        </p>
      )}

      {proforma?.descuento.estado === 'aprobado' && (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          El descuento ya está aprobado. Si cambias productos, cantidades, precios o descuentos,
          habrá que aprobarlo otra vez.
        </p>
      )}

      <Seccion titulo="Cliente y condiciones">
        <div className="grid items-start gap-x-4 gap-y-4 md:grid-cols-2">
          <div className="md:col-span-2">
            {cliente ? (
              <div className="grid gap-2">
                <Label htmlFor="proforma-cliente-elegido">Cliente</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <output
                    id="proforma-cliente-elegido"
                    className="rounded-md border bg-muted/40 px-3 py-1.5 text-sm"
                  >
                    <span className="font-medium">{cliente.nombre}</span>{' '}
                    <span className="text-muted-foreground">{cliente.documento}</span>
                  </output>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setCliente(null);
                      setTimeout(() => buscadorCliente.current?.focus(), 0);
                    }}
                  >
                    Cambiar cliente
                  </Button>
                </div>
              </div>
            ) : (
              <Buscador
                id="proforma-cliente"
                ref={buscadorCliente}
                etiqueta="Cliente"
                placeholder="Escribe el nombre, RUC o DNI"
                buscar={buscarClientesParaProforma}
                elegir={elegirCliente}
                error={errors.clienteId?.message}
                mostrar={(c) => (
                  <>
                    <span className="font-medium">{c.nombre}</span>{' '}
                    <span className="text-muted-foreground">
                      {ETIQUETAS_TIPOS_DOCUMENTO[c.tipoDocumento]} {c.numeroDocumento}
                    </span>
                  </>
                )}
              />
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="proforma-moneda">Moneda</Label>
            <Controller
              control={control}
              name="moneda"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(valor) => {
                    if (valor !== field.value) avisarCambioDePrecios();
                    field.onChange(valor);
                  }}
                >
                  <SelectTrigger id="proforma-moneda" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONEDAS.map((valor) => (
                      <SelectItem key={valor} value={valor}>
                        {ETIQUETAS_MONEDAS[valor]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          {moneda === 'USD' ? (
            <Campo
              className="mb-0"
              etiqueta="Tipo de cambio (S/ por US$)"
              inputMode="decimal"
              autoComplete="off"
              placeholder="3.750"
              error={errors.tipoCambio?.message}
              {...register('tipoCambio')}
            />
          ) : (
            <div className="hidden md:block" />
          )}
          <Campo
            className="mb-0"
            etiqueta="Días de vigencia"
            inputMode="numeric"
            autoComplete="off"
            error={errors.diasVigencia?.message}
            {...register('diasVigencia')}
          />
          <Campo
            className="mb-0"
            etiqueta="Condición de pago"
            autoComplete="off"
            list="proforma-condiciones-pago"
            placeholder={configuracion.condicionesPago[0] ?? 'Por ejemplo, contado'}
            error={errors.condicionPago?.message}
            {...register('condicionPago')}
          />
          <datalist id="proforma-condiciones-pago">
            {configuracion.condicionesPago.map((condicion) => (
              <option key={condicion} value={condicion} />
            ))}
          </datalist>
        </div>
      </Seccion>

      <Seccion
        titulo="Productos"
        descripcion="Cantidad y valor unitario sin IGV en la unidad del producto. Enter pasa al siguiente campo. El descuento es opcional (Tab desde el precio) y pide motivo."
      >
        {revisarPrecios && (
          <Aviso tipo="error">
            Cambiaste el cliente o la moneda: revisa los precios de los productos ya agregados.
          </Aviso>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="w-24 py-2 pr-2 font-medium">Código</th>
                <th className="py-2 pr-2 font-medium">Descripción</th>
                <th className="w-36 py-2 pr-2 font-medium">Cantidad</th>
                <th className="w-44 py-2 pr-2 font-medium">V. unit. sin IGV</th>
                <th className="w-24 py-2 pr-2 font-medium">Dscto. %</th>
                <th className="w-32 py-2 pr-2 text-right font-medium">V. venta</th>
                <th className="w-10 py-2" />
              </tr>
            </thead>
            <tbody>
              {lineas.fields.map((campo, indice) => (
                <FilaLinea
                  key={campo.idCampo}
                  indice={indice}
                  control={control}
                  register={register}
                  moneda={moneda}
                  disponible={verStock ? (disponible[campo.productoId] ?? null) : undefined}
                  errores={errors.lineas?.[indice]}
                  alTerminarCantidad={() => {
                    setFocus(campoLinea(indice, 'precio'), { shouldSelect: true });
                  }}
                  alTerminarPrecio={() => buscadorProducto.current?.focus()}
                  alTerminarDescuento={(conDescuento) => {
                    if (conDescuento) setFocus(campoLinea(indice, 'motivoDescuento'));
                    else buscadorProducto.current?.focus();
                  }}
                  quitar={() => {
                    lineas.remove(indice);
                    buscadorProducto.current?.focus();
                  }}
                />
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 max-w-xl">
          <Buscador
            id="proforma-producto"
            ref={buscadorProducto}
            etiqueta="Agregar producto"
            placeholder={cliente ? 'Escribe el código o el nombre' : 'Primero elige el cliente'}
            deshabilitado={!cliente}
            buscar={buscarProductosParaProforma}
            elegir={agregarProducto}
            error={errorLineas}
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
        <Totales control={control} tasaIgv={tasaIgv} moneda={moneda} tope={topeDescuento} />
      </Seccion>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : proforma ? 'Guardar cambios' : 'Guardar borrador'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push(proforma ? `/proformas/${proforma.id}` : '/proformas');
          }}
        >
          Cancelar
        </Button>
        <span className="text-sm text-muted-foreground">Ctrl+Enter para guardar</span>
      </div>
    </form>
  );
}

/** Cantidad, precio y descuento ya válidos de una línea, o null si falta algo todavía. */
function montosDe(linea: LineaFormulario) {
  const c = cantidadSchema.safeParse(linea.cantidad);
  const p = precioSchema.safeParse(linea.precio);
  const d = descuentoSchema.safeParse(linea.descuento === '' ? '0' : linea.descuento);
  if (!c.success || !p.success || !d.success || validarCantidadEnUnidad(c.data, linea.unidad)) {
    return null;
  }
  return { cantidad: c.data, precio: p.data, descuento: d.data };
}

function FilaLinea({
  indice,
  control,
  register,
  moneda,
  disponible,
  errores,
  alTerminarCantidad,
  alTerminarPrecio,
  alTerminarDescuento,
  quitar,
}: {
  indice: number;
  control: Control<ValoresFormulario, unknown, DatosProforma>;
  register: UseFormRegister<ValoresFormulario>;
  moneda: Moneda;
  /** Sin permiso para ver stock: undefined. Consultando: null. */
  disponible: string | null | undefined;
  errores:
    | {
        cantidad?: { message?: string };
        precio?: { message?: string };
        descuento?: { message?: string };
        motivoDescuento?: { message?: string };
      }
    | undefined;
  alTerminarCantidad: () => void;
  alTerminarPrecio: () => void;
  alTerminarDescuento: (conDescuento: boolean) => void;
  quitar: () => void;
}) {
  // Cada fila escucha solo sus campos: con cientos de líneas, escribir sigue siendo fluido.
  const linea = useWatch({ control, name: `lineas.${String(indice)}` as `lineas.${number}` });
  const montos = montosDe(linea);
  const calculo = montos
    ? importeConDescuento(montos.cantidad, montos.precio, montos.descuento)
    : null;
  const conDescuento = montos !== null && tieneDescuento(montos.descuento);
  // El motivo se pide en cuanto se escribe un porcentaje distinto de cero.
  const pideMotivo = /[1-9]/.test(linea.descuento);
  const errorCantidad =
    errores?.cantidad?.message ??
    (cantidadSchema.safeParse(linea.cantidad).success
      ? (validarCantidadEnUnidad(normalizarCantidad(linea.cantidad), linea.unidad) ?? undefined)
      : undefined);
  const idFila = `linea-${String(indice)}`;
  const descripcion = `${linea.codigo} ${linea.descripcion}`;

  const alPresionar = (siguiente: () => void) => (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === 'Enter' && !evento.ctrlKey && !evento.metaKey) {
      evento.preventDefault();
      siguiente();
    }
  };

  return (
    <tr className="border-b align-top" aria-label={descripcion}>
      <td className="py-2 pr-2 tabular-nums">{linea.codigo}</td>
      <td className="py-2 pr-2">
        {linea.descripcion}
        {disponible !== undefined && (
          <StockDisponible
            disponible={disponible}
            cantidad={linea.cantidad}
            unidad={linea.unidad}
          />
        )}
        {pideMotivo && (
          <div className="mt-1.5">
            <Input
              id={`${idFila}-motivo`}
              aria-label={`Motivo del descuento de ${descripcion}`}
              placeholder="Motivo del descuento"
              autoComplete="off"
              className="h-8"
              aria-invalid={errores?.motivoDescuento?.message ? true : undefined}
              aria-describedby={
                errores?.motivoDescuento?.message ? `${idFila}-motivo-error` : undefined
              }
              {...register(campoLinea(indice, 'motivoDescuento'))}
              onKeyDown={alPresionar(() => {
                alTerminarDescuento(false);
              })}
            />
            {errores?.motivoDescuento?.message && (
              <p id={`${idFila}-motivo-error`} className="mt-1 text-xs text-destructive">
                {errores.motivoDescuento.message}
              </p>
            )}
          </div>
        )}
      </td>
      <td className="py-1.5 pr-2">
        <div className="flex items-center gap-1.5">
          <Input
            id={`${idFila}-cantidad`}
            aria-label={`Cantidad de ${descripcion} en ${linea.unidad}`}
            inputMode="decimal"
            autoComplete="off"
            className="h-8 text-right tabular-nums"
            aria-invalid={errorCantidad ? true : undefined}
            aria-describedby={errorCantidad ? `${idFila}-cantidad-error` : undefined}
            {...register(campoLinea(indice, 'cantidad'))}
            onKeyDown={alPresionar(alTerminarCantidad)}
          />
          <span className="w-10 text-muted-foreground">{linea.unidad}</span>
        </div>
        {errorCantidad && (
          <p id={`${idFila}-cantidad-error`} className="mt-1 text-xs text-destructive">
            {errorCantidad}
          </p>
        )}
      </td>
      <td className="py-1.5 pr-2">
        <Input
          id={`${idFila}-precio`}
          aria-label={`Valor unitario sin IGV de ${descripcion}`}
          inputMode="decimal"
          autoComplete="off"
          className="h-8 text-right tabular-nums"
          aria-invalid={errores?.precio?.message ? true : undefined}
          aria-describedby={`${idFila}-precio-ayuda`}
          {...register(campoLinea(indice, 'precio'))}
          onKeyDown={alPresionar(alTerminarPrecio)}
        />
        <p
          id={`${idFila}-precio-ayuda`}
          className={
            errores?.precio?.message
              ? 'mt-1 text-xs text-destructive'
              : 'mt-1 text-xs text-muted-foreground'
          }
        >
          {errores?.precio?.message ?? linea.sugerencia}
        </p>
      </td>
      <td className="py-1.5 pr-2">
        <Input
          id={`${idFila}-descuento`}
          aria-label={`Descuento en porcentaje de ${descripcion}`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          className="h-8 text-right tabular-nums"
          aria-invalid={errores?.descuento?.message ? true : undefined}
          aria-describedby={errores?.descuento?.message ? `${idFila}-descuento-error` : undefined}
          {...register(campoLinea(indice, 'descuento'))}
          onKeyDown={alPresionar(() => {
            alTerminarDescuento(pideMotivo);
          })}
        />
        {errores?.descuento?.message && (
          <p id={`${idFila}-descuento-error`} className="mt-1 text-xs text-destructive">
            {errores.descuento.message}
          </p>
        )}
      </td>
      <td className="py-2 pr-2 text-right tabular-nums">
        {calculo ? (
          <>
            {formatearMonto(calculo.importe, moneda)}
            {conDescuento && (
              <span className="block text-xs text-muted-foreground">
                −{formatearMonto(calculo.descuento, moneda)}
              </span>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Quitar ${descripcion}`}
          onClick={quitar}
        >
          <Trash2 />
        </Button>
      </td>
    </tr>
  );
}

function Totales({
  control,
  tasaIgv,
  moneda,
  tope,
}: {
  control: Control<ValoresFormulario, unknown, DatosProforma>;
  tasaIgv: string;
  moneda: Moneda;
  tope: string;
}) {
  const lineas = useWatch({ control, name: 'lineas' });
  const montos = lineas.map(montosDe);
  const completos = montos.every((m) => m !== null);
  const suma = calcularProforma(
    montos.filter((m) => m !== null),
    tasaIgv,
  );
  const tasa = formatearCantidad(normalizarCantidad(tasaIgv));
  const sobreTope = superaTope(suma.maximo, tope);

  return (
    <>
      {sobreTope && (
        <div className="mt-4">
          <Aviso tipo="error">
            Un descuento de {suma.maximo} % supera el tope de {tope} %: el Encargado o el
            Administrador debe aprobarlo antes de emitir.
          </Aviso>
        </div>
      )}
      <dl
        aria-label="Totales"
        className="mt-6 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular-nums"
      >
        {tieneDescuento(suma.descuentos) && (
          <>
            <dt className="text-muted-foreground">Descuentos</dt>
            <dd className="text-right">−{formatearMonto(suma.descuentos, moneda)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Gravado</dt>
        <dd className="text-right">{formatearMonto(suma.gravado, moneda)}</dd>
        <dt className="text-muted-foreground">IGV ({tasa} %)</dt>
        <dd className="text-right">{formatearMonto(suma.igv, moneda)}</dd>
        <dt className="font-semibold">Total</dt>
        <dd className="text-right font-semibold">{formatearMonto(suma.total, moneda)}</dd>
        {!completos && (
          <dd className="col-span-2 text-xs text-muted-foreground">
            Falta la cantidad o el precio de algún producto.
          </dd>
        )}
      </dl>
    </>
  );
}

/** Stock que se puede vender hoy. Avisa si la cantidad pedida no alcanza (la proforma no reserva). */
function StockDisponible({
  disponible,
  cantidad,
  unidad,
}: {
  disponible: string | null;
  cantidad: string;
  unidad: Unidad;
}) {
  if (disponible === null) {
    return <p className="mt-1 text-xs text-muted-foreground">Consultando stock…</p>;
  }
  const pedida = cantidadSchema.safeParse(cantidad);
  const falta = pedida.success && compararCantidades(pedida.data, disponible) > 0;
  return (
    <p className={falta ? 'mt-1 text-xs text-destructive' : 'mt-1 text-xs text-muted-foreground'}>
      Disponible: {formatearCantidad(disponible)} {unidad}
      {falta && ' · no alcanza'}
    </p>
  );
}
