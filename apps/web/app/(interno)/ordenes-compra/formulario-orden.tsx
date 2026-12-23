'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  ETIQUETAS_MONEDAS,
  ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR,
  MONEDAS,
  cantidadSchema,
  datosOrdenCompraSchema,
  formatearCantidad,
  formatearMonto,
  importeLinea,
  normalizarCantidad,
  precioSchema,
  totales,
  unidadesCompatibles,
  validarCantidadEnUnidad,
  type Almacen,
  type DatosOrdenCompra,
  type Moneda,
  type OrdenCompra,
  type ProductoResumen,
  type ProveedorResumen,
  type Unidad,
} from '@lotiva/shared';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, type KeyboardEvent } from 'react';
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
import { Textarea } from '@/components/ui/textarea';
import {
  buscarProductosParaProforma,
  buscarProveedoresParaOrden,
  crearOrdenCompra,
  editarOrdenCompra,
} from '../../acciones';
import { Aviso, Campo, Seccion } from '../../componentes/ui';
import { Buscador } from '../proformas/buscador';

interface LineaFormulario {
  /** Solo para la pantalla: identifica la línea aunque cambie de posición. */
  clave: string;
  productoId: string;
  codigo: string;
  descripcion: string;
  /** Unidad base del producto. */
  unidadProducto: Unidad;
  unidad: Unidad;
  cantidad: string;
  precio: string;
}

interface ValoresFormulario {
  proveedorId: string;
  almacenId: string;
  moneda: Moneda;
  tipoCambio: string;
  fechaEntrega: string;
  condicionPago: string;
  notas: string;
  lineas: LineaFormulario[];
}

interface ProveedorElegido {
  id: string;
  nombre: string;
  documento: string;
}

// El esquema compartido ignora los datos que son solo de pantalla (código, descripción…).
const resolver = zodResolver(datosOrdenCompraSchema) as unknown as Resolver<
  ValoresFormulario,
  unknown,
  DatosOrdenCompra
>;

const campoLinea = <C extends 'cantidad' | 'precio' | 'unidad'>(i: number, campo: C) =>
  `lineas.${String(i)}.${campo}` as `lineas.${number}.${C}`;

function valoresIniciales(orden: OrdenCompra | undefined, almacenes: Almacen[]): ValoresFormulario {
  return {
    proveedorId: orden?.proveedor.id ?? '',
    // Una orden nueva propone el primer almacén activo.
    almacenId: orden?.almacen.id ?? almacenes[0]?.id ?? '',
    moneda: orden?.moneda ?? 'PEN',
    tipoCambio: orden?.tipoCambio ?? '',
    fechaEntrega: orden?.fechaEntrega ?? '',
    condicionPago: orden?.condicionPago ?? '',
    notas: orden?.notas ?? '',
    lineas: (orden?.lineas ?? []).map((linea) => ({
      clave: crypto.randomUUID(),
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidadProducto: linea.unidadProducto,
      unidad: linea.unidad,
      cantidad: normalizarCantidad(linea.cantidad),
      precio: normalizarCantidad(linea.precio),
    })),
  };
}

/**
 * Crear o editar una orden de compra. Pensado para el teclado como la proforma:
 * buscar el producto, Enter, cantidad, Enter, costo, Enter. Ctrl+Enter guarda.
 * Los totales se calculan con las mismas funciones que la API; la API recalcula al guardar.
 */
export function FormularioOrden({
  orden,
  almacenes,
  tasaIgv,
}: {
  orden?: OrdenCompra;
  /** Almacenes activos. */
  almacenes: Almacen[];
  tasaIgv: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [proveedor, setProveedor] = useState<ProveedorElegido | null>(
    orden
      ? {
          id: orden.proveedor.id,
          nombre: orden.proveedor.nombre,
          documento: `${orden.proveedor.tipoDocumento.toUpperCase()} ${orden.proveedor.numeroDocumento}`,
        }
      : null,
  );
  const buscadorProducto = useRef<HTMLInputElement>(null);
  const buscadorProveedor = useRef<HTMLInputElement>(null);
  const tasa = orden?.tasaIgv ?? tasaIgv;
  // Un almacén ya elegido que después se desactivó se sigue mostrando.
  const opcionesAlmacen =
    orden && !almacenes.some((a) => a.id === orden.almacen.id)
      ? [...almacenes, { ...orden.almacen, direccion: null, activo: false }]
      : almacenes;

  const formulario = useForm<ValoresFormulario, unknown, DatosOrdenCompra>({
    resolver,
    defaultValues: valoresIniciales(orden, almacenes),
  });
  const { control, register, setValue, getValues, setFocus } = formulario;
  const { errors, isSubmitting } = formulario.formState;
  const lineas = useFieldArray({ control, name: 'lineas', keyName: 'idCampo' });
  const moneda = useWatch({ control, name: 'moneda' });

  const elegirProveedor = (elegido: ProveedorResumen) => {
    setProveedor({
      id: elegido.id,
      nombre: elegido.nombre,
      documento: `${ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[elegido.tipoDocumento]} ${elegido.numeroDocumento}`,
    });
    setValue('proveedorId', elegido.id, { shouldDirty: true, shouldValidate: true });
    setTimeout(() => buscadorProducto.current?.focus(), 0);
  };

  const agregarProducto = (producto: ProductoResumen) => {
    lineas.append(
      {
        clave: crypto.randomUUID(),
        productoId: producto.id,
        codigo: producto.codigo,
        descripcion: producto.nombre,
        unidadProducto: producto.unidadBase,
        unidad: producto.unidadBase,
        cantidad: '',
        precio: '',
      },
      { focusName: `lineas.${String(lineas.fields.length)}.cantidad` },
    );
  };

  const guardar = formulario.handleSubmit(async (datos) => {
    setError(null);
    const respuesta = orden
      ? await editarOrdenCompra(orden.id, datos)
      : await crearOrdenCompra(datos);
    if (respuesta.tipo === 'error' || !respuesta.ordenId) {
      setError(respuesta.mensaje);
      return;
    }
    toast.success(respuesta.mensaje);
    formulario.reset(getValues());
    router.push(`/ordenes-compra/${respuesta.ordenId}`);
  });

  const errorLineas = errors.lineas?.message ?? errors.lineas?.root?.message;

  return (
    <form
      noValidate
      className="grid gap-6"
      aria-label={orden ? `Editar orden ${orden.numero}` : 'Nueva orden de compra'}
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
      {orden && orden.estado !== 'borrador' && (
        <p className="rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground">
          Al guardar, la orden vuelve a <strong>Borrador</strong> y hay que emitirla de nuevo.
        </p>
      )}

      <Seccion titulo="Proveedor y condiciones">
        <div className="grid items-start gap-x-4 gap-y-4 md:grid-cols-2">
          <div className="md:col-span-2">
            {proveedor ? (
              <div className="grid gap-2">
                <Label htmlFor="orden-proveedor-elegido">Proveedor</Label>
                <div className="flex flex-wrap items-center gap-3">
                  <output
                    id="orden-proveedor-elegido"
                    className="rounded-md border bg-muted/40 px-3 py-1.5 text-sm"
                  >
                    <span className="font-medium">{proveedor.nombre}</span>{' '}
                    <span className="text-muted-foreground">{proveedor.documento}</span>
                  </output>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setProveedor(null);
                      setTimeout(() => buscadorProveedor.current?.focus(), 0);
                    }}
                  >
                    Cambiar proveedor
                  </Button>
                </div>
              </div>
            ) : (
              <Buscador
                id="orden-proveedor"
                ref={buscadorProveedor}
                etiqueta="Proveedor"
                placeholder="Escribe la razón social o el RUC"
                buscar={buscarProveedoresParaOrden}
                elegir={elegirProveedor}
                error={errors.proveedorId?.message}
                mostrar={(p) => (
                  <>
                    <span className="font-medium">{p.nombre}</span>{' '}
                    <span className="text-muted-foreground">
                      {ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[p.tipoDocumento]} {p.numeroDocumento}
                    </span>
                  </>
                )}
              />
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="orden-almacen">Recibir en</Label>
            <Controller
              control={control}
              name="almacenId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="orden-almacen"
                    className="w-full"
                    aria-invalid={errors.almacenId ? true : undefined}
                  >
                    <SelectValue placeholder="Elige el almacén" />
                  </SelectTrigger>
                  <SelectContent>
                    {opcionesAlmacen.map((almacen) => (
                      <SelectItem key={almacen.id} value={almacen.id}>
                        {almacen.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.almacenId && (
              <p className="text-sm text-destructive">{errors.almacenId.message}</p>
            )}
          </div>
          <Campo
            className="mb-0"
            etiqueta="Entrega esperada (opcional)"
            type="date"
            error={errors.fechaEntrega?.message}
            {...register('fechaEntrega')}
          />
          <div className="grid gap-2">
            <Label htmlFor="orden-moneda">Moneda</Label>
            <Controller
              control={control}
              name="moneda"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="orden-moneda" className="w-full">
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
            etiqueta="Condición de pago (opcional)"
            autoComplete="off"
            placeholder="Por ejemplo, crédito 30 días"
            error={errors.condicionPago?.message}
            {...register('condicionPago')}
          />
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="orden-notas">Notas (opcional)</Label>
            <Textarea
              id="orden-notas"
              rows={2}
              aria-invalid={errors.notas ? true : undefined}
              {...register('notas')}
            />
            {errors.notas && <p className="text-sm text-destructive">{errors.notas.message}</p>}
          </div>
        </div>
      </Seccion>

      <Seccion
        titulo="Productos"
        descripcion="Cantidad y costo unitario sin IGV en la unidad de compra (por ejemplo, kg para un producto que se maneja en g). Enter pasa al siguiente campo."
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[50rem] text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="w-24 py-2 pr-2 font-medium">Código</th>
                <th className="py-2 pr-2 font-medium">Descripción</th>
                <th className="w-28 py-2 pr-2 font-medium">Unidad</th>
                <th className="w-32 py-2 pr-2 font-medium">Cantidad</th>
                <th className="w-40 py-2 pr-2 font-medium">Costo unit. sin IGV</th>
                <th className="w-32 py-2 pr-2 text-right font-medium">Importe</th>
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
                  errores={errors.lineas?.[indice]}
                  alTerminarCantidad={() => {
                    setFocus(campoLinea(indice, 'precio'), { shouldSelect: true });
                  }}
                  alTerminarPrecio={() => buscadorProducto.current?.focus()}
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
            id="orden-producto"
            ref={buscadorProducto}
            etiqueta="Agregar producto"
            placeholder="Escribe el código o el nombre"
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
        <Totales control={control} tasaIgv={tasa} moneda={moneda} />
      </Seccion>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Guardando…' : orden ? 'Guardar cambios' : 'Guardar borrador'}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            router.push(orden ? `/ordenes-compra/${orden.id}` : '/ordenes-compra');
          }}
        >
          Cancelar
        </Button>
        <span className="text-sm text-muted-foreground">Ctrl+Enter para guardar</span>
      </div>
    </form>
  );
}

/** Importe de una línea, o null si la cantidad o el costo no son válidos todavía. */
function importeDe(cantidad: string, precio: string, unidad: Unidad): string | null {
  const c = cantidadSchema.safeParse(cantidad);
  const p = precioSchema.safeParse(precio);
  if (!c.success || !p.success || validarCantidadEnUnidad(c.data, unidad)) return null;
  return importeLinea(c.data, p.data);
}

function FilaLinea({
  indice,
  control,
  register,
  moneda,
  errores,
  alTerminarCantidad,
  alTerminarPrecio,
  quitar,
}: {
  indice: number;
  control: Control<ValoresFormulario, unknown, DatosOrdenCompra>;
  register: UseFormRegister<ValoresFormulario>;
  moneda: Moneda;
  errores: { cantidad?: { message?: string }; precio?: { message?: string } } | undefined;
  alTerminarCantidad: () => void;
  alTerminarPrecio: () => void;
  quitar: () => void;
}) {
  // Cada fila escucha solo sus campos: con cientos de líneas, escribir sigue siendo fluido.
  const linea = useWatch({ control, name: `lineas.${String(indice)}` as `lineas.${number}` });
  const importe = importeDe(linea.cantidad, linea.precio, linea.unidad);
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
      <td className="py-2 pr-2">{linea.descripcion}</td>
      <td className="py-1.5 pr-2">
        <Controller
          control={control}
          name={campoLinea(indice, 'unidad')}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                size="sm"
                className="w-full"
                aria-label={`Unidad de compra de ${descripcion}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {unidadesCompatibles(linea.unidadProducto).map((unidad) => (
                  <SelectItem key={unidad} value={unidad}>
                    {unidad}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </td>
      <td className="py-1.5 pr-2">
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
        {errorCantidad && (
          <p id={`${idFila}-cantidad-error`} className="mt-1 text-xs text-destructive">
            {errorCantidad}
          </p>
        )}
      </td>
      <td className="py-1.5 pr-2">
        <Input
          id={`${idFila}-precio`}
          aria-label={`Costo unitario sin IGV de ${descripcion} por ${linea.unidad}`}
          inputMode="decimal"
          autoComplete="off"
          className="h-8 text-right tabular-nums"
          aria-invalid={errores?.precio?.message ? true : undefined}
          aria-describedby={errores?.precio?.message ? `${idFila}-precio-error` : undefined}
          {...register(campoLinea(indice, 'precio'))}
          onKeyDown={alPresionar(alTerminarPrecio)}
        />
        {errores?.precio?.message && (
          <p id={`${idFila}-precio-error`} className="mt-1 text-xs text-destructive">
            {errores.precio.message}
          </p>
        )}
      </td>
      <td className="py-2 pr-2 text-right tabular-nums">
        {importe ? (
          formatearMonto(importe, moneda)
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
}: {
  control: Control<ValoresFormulario, unknown, DatosOrdenCompra>;
  tasaIgv: string;
  moneda: Moneda;
}) {
  const lineas = useWatch({ control, name: 'lineas' });
  const importes = lineas.map((l) => importeDe(l.cantidad, l.precio, l.unidad));
  const completos = importes.every((i) => i !== null);
  const suma = totales(
    importes.filter((i): i is string => i !== null),
    tasaIgv,
  );
  const tasa = formatearCantidad(normalizarCantidad(tasaIgv));

  return (
    <dl
      aria-label="Totales"
      className="mt-6 ml-auto grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm tabular-nums"
    >
      <dt className="text-muted-foreground">Subtotal</dt>
      <dd className="text-right">{formatearMonto(suma.gravado, moneda)}</dd>
      <dt className="text-muted-foreground">IGV ({tasa} %)</dt>
      <dd className="text-right">{formatearMonto(suma.igv, moneda)}</dd>
      <dt className="font-semibold">Total</dt>
      <dd className="text-right font-semibold">{formatearMonto(suma.total, moneda)}</dd>
      {!completos && (
        <dd className="col-span-2 text-xs text-muted-foreground">
          Falta la cantidad o el costo de algún producto.
        </dd>
      )}
    </dl>
  );
}
