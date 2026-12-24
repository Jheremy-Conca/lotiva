import {
  ESTADOS_CON_PRECIO_DE_REFERENCIA,
  ETIQUETAS_MONEDAS,
  formatearCantidad,
  formatearMonto,
  mensajeProforma,
  normalizarCantidad,
  proformaSchema,
  tieneDescuento,
  type Proforma,
} from '@lotiva/shared';
import { ClipboardCheck, FileDown, Pencil } from 'lucide-react';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { almacenesParaFiltro } from '../../inventario/datos';
import { AccionesProforma } from '../acciones-proforma';
import { CrearPedido } from '../crear-pedido';
import { EstadoProformaInsignia } from '../estado-proforma';
import { CopiarMensaje, DuplicarProforma } from '../herramientas-venta';
import {
  puedeAnularProforma,
  puedeEditarProforma,
  puedeEmitirProforma,
} from '../permisos-proforma';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FichaProforma({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proformas.ver')) return <SinPermiso />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/proformas/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Proforma" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const proforma = proformaSchema.parse(respuesta.cuerpo);
  const permisos = {
    emitir: puedeEmitirProforma(sesion, proforma),
    anular: puedeAnularProforma(sesion, proforma),
    // Nadie aprueba el descuento de su propia proforma; la API también lo impide.
    aprobarDescuento:
      sesion.permisos.includes('proformas.aprobar_descuentos') &&
      proforma.vendedor.id !== sesion.usuario.id,
  };
  // El pedido se crea cuando el cliente acepta una proforma emitida. "Aceptada" quiere decir
  // que ya tiene un pedido vigente.
  const puedeCrearPedido =
    sesion.permisos.includes('pedidos.crear') &&
    (proforma.estado === 'emitida' || proforma.estado === 'enviada') &&
    (proforma.vendedor.id === sesion.usuario.id || sesion.permisos.includes('proformas.editar'));
  const almacenes = puedeCrearPedido ? await almacenesParaFiltro() : null;
  const empresa = sesion.empresaActiva.nombreComercial ?? sesion.empresaActiva.razonSocial;
  const mensaje = ESTADOS_CON_PRECIO_DE_REFERENCIA.includes(proforma.estado)
    ? mensajeProforma(proforma, sesion.usuario.nombre, empresa)
    : null;

  return (
    <>
      <Encabezado titulo={`Proforma ${proforma.numero}`} descripcion={proforma.cliente.nombre}>
        <div className="flex flex-wrap items-center gap-3">
          <EstadoProformaInsignia estado={proforma.estado} />
          <Button variant="outline" asChild>
            {/* Se abre en otra pestaña; desde ahí se descarga o se imprime. */}
            <a href={`/proformas/${proforma.id}/pdf`} target="_blank" rel="noopener">
              <FileDown />
              {ESTADOS_CON_PRECIO_DE_REFERENCIA.includes(proforma.estado)
                ? 'PDF'
                : 'Vista previa PDF'}
            </a>
          </Button>
          {proforma.estado === 'aceptada' && sesion.permisos.includes('pedidos.ver') && (
            <Button variant="outline" asChild>
              <Link href={`/pedidos?busqueda=${encodeURIComponent(proforma.numero)}`}>
                <ClipboardCheck />
                Ver pedido
              </Link>
            </Button>
          )}
          {puedeCrearPedido && almacenes && (
            <CrearPedido proforma={proforma} almacenes={almacenes} />
          )}
          {mensaje && <CopiarMensaje texto={mensaje} />}
          {sesion.permisos.includes('proformas.crear') && (
            <DuplicarProforma proformaId={proforma.id} />
          )}
          {puedeEditarProforma(sesion, proforma) && (
            <Button variant="outline" asChild>
              <Link href={`/proformas/${proforma.id}/editar`}>
                <Pencil />
                Editar
              </Link>
            </Button>
          )}
        </div>
      </Encabezado>
      {(permisos.emitir || permisos.anular || permisos.aprobarDescuento) && (
        <AccionesProforma
          // Al cambiar de estado, se vuelve a montar con la proforma nueva.
          key={proforma.actualizadoEn}
          proforma={proforma}
          permisos={permisos}
        />
      )}
      <Historial proforma={proforma} />
      <Datos proforma={proforma} />
      <Lineas proforma={proforma} />
      <div>
        <Button variant="ghost" asChild>
          <Link href="/proformas">Volver a proformas</Link>
        </Button>
      </div>
    </>
  );
}

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Quién la emitió o la anuló, cuándo y por qué. */
function Historial({ proforma }: { proforma: Proforma }) {
  const { emision, anulacion } = proforma;
  const cuando = (momento: string) => formatoMomento.format(new Date(momento));
  return (
    <>
      {anulacion && (
        <Aviso tipo="error">
          Anulada por {anulacion.por.nombre} el {cuando(anulacion.en)} · Motivo: {anulacion.motivo}
        </Aviso>
      )}
      {proforma.descuento.estado === 'por_aprobar' && !anulacion && (
        <Aviso tipo="error">
          Un descuento de {proforma.descuento.maximo} % supera el tope de {proforma.descuento.tope}{' '}
          %: el Encargado o el Administrador debe aprobarlo antes de emitir.
        </Aviso>
      )}
      {proforma.descuento.aprobacion && (
        <p className="text-sm text-muted-foreground">
          Descuento aprobado por {proforma.descuento.aprobacion.por.nombre} el{' '}
          {cuando(proforma.descuento.aprobacion.en)}.
        </p>
      )}
      {emision && !anulacion && (
        <Aviso tipo="exito">
          Emitida por {emision.por.nombre} el {cuando(emision.en)}
        </Aviso>
      )}
      {proforma.estado === 'borrador' && (
        <p className="text-sm text-muted-foreground">
          Borrador: su PDF lleva marca de agua. Emítela cuando esté lista para el cliente.
        </p>
      )}
    </>
  );
}

function Datos({ proforma }: { proforma: Proforma }) {
  const vacio = <span className="text-muted-foreground">—</span>;
  const vigencia =
    proforma.diasVigencia === 0
      ? 'vence el mismo día'
      : `${String(proforma.diasVigencia)} ${proforma.diasVigencia === 1 ? 'día' : 'días'}`;
  return (
    <Seccion titulo="Datos de la proforma">
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
        <dt className="text-muted-foreground">Cliente</dt>
        <dd>
          <span className="font-medium">{proforma.cliente.nombre}</span>{' '}
          <span className="text-muted-foreground">
            {proforma.cliente.tipoDocumento.toUpperCase()} {proforma.cliente.numeroDocumento}
          </span>
        </dd>
        <dt className="text-muted-foreground">Dirección</dt>
        <dd>{proforma.cliente.direccion ?? vacio}</dd>
        <dt className="text-muted-foreground">Vendedor</dt>
        <dd>{proforma.vendedor.nombre}</dd>
        <dt className="text-muted-foreground">Fecha de emisión</dt>
        <dd className="tabular-nums">{formatearDia(proforma.fechaEmision)}</dd>
        <dt className="text-muted-foreground">Vence</dt>
        <dd className="tabular-nums">
          {formatearDia(proforma.fechaVencimiento)}{' '}
          <span className="text-muted-foreground">({vigencia})</span>
        </dd>
        <dt className="text-muted-foreground">Moneda</dt>
        <dd>
          {ETIQUETAS_MONEDAS[proforma.moneda]}
          {proforma.tipoCambio && (
            <span className="text-muted-foreground">
              {' '}
              · tipo de cambio {normalizarCantidad(proforma.tipoCambio)}
            </span>
          )}
        </dd>
        <dt className="text-muted-foreground">Condición de pago</dt>
        <dd>{proforma.condicionPago ?? vacio}</dd>
      </dl>
    </Seccion>
  );
}

function Lineas({ proforma }: { proforma: Proforma }) {
  const tasa = formatearCantidad(normalizarCantidad(proforma.tasaIgv));
  const monto = (valor: string) => formatearMonto(valor, proforma.moneda);
  return (
    <Seccion titulo="Productos">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Código</TableHead>
            <TableHead>Descripción</TableHead>
            <TableHead>Unidad</TableHead>
            <TableHead className="text-right">Cant.</TableHead>
            <TableHead className="text-right">V. unit. sin IGV</TableHead>
            <TableHead className="text-right">Dscto.</TableHead>
            <TableHead className="text-right">V. venta</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {proforma.lineas.map((linea, indice) => (
            <TableRow key={`${linea.productoId}-${String(indice)}`}>
              <TableCell className="tabular-nums">{linea.codigo}</TableCell>
              <TableCell className="whitespace-normal">
                {linea.descripcion}
                {tieneDescuento(linea.descuento) && (
                  <span className="block text-xs text-muted-foreground">
                    Descuento: {linea.motivoDescuento}
                    {linea.descuentoPor && linea.descuentoEn && (
                      <>
                        {' '}
                        · {linea.descuentoPor.nombre},{' '}
                        {formatoMomento.format(new Date(linea.descuentoEn))}
                      </>
                    )}
                  </span>
                )}
              </TableCell>
              <TableCell>{linea.unidad}</TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(linea.cantidad)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearCantidad(normalizarCantidad(linea.precio))}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {tieneDescuento(linea.descuento) ? (
                  <>
                    {formatearCantidad(linea.descuento)} %
                    <span className="block text-xs text-muted-foreground">
                      −{monto(linea.descuentoMonto)}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">{monto(linea.importe)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter className="tabular-nums">
          {tieneDescuento(proforma.descuentos) && (
            <TableRow>
              <TableCell colSpan={6} className="text-right">
                Descuentos
              </TableCell>
              <TableCell className="text-right">−{monto(proforma.descuentos)}</TableCell>
            </TableRow>
          )}
          <TableRow>
            <TableCell colSpan={6} className="text-right">
              Gravado
            </TableCell>
            <TableCell className="text-right">{monto(proforma.gravado)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={6} className="text-right">
              IGV ({tasa} %)
            </TableCell>
            <TableCell className="text-right">{monto(proforma.igv)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={6} className="text-right font-semibold">
              Total
            </TableCell>
            <TableCell className="text-right font-semibold">{monto(proforma.total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </Seccion>
  );
}
