import {
  ETIQUETAS_TIPOS_MOVIMIENTO,
  formatearCantidad,
  formatearMonto,
  respuestaKardexSchema,
  type MovimientoKardex,
  type RespuestaKardex,
} from '@lotiva/shared';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../../componentes/marco';
import { Paginacion } from '../../../componentes/paginacion';
import { Aviso } from '../../../componentes/ui';
import { almacenesParaFiltro, consulta } from '../datos';
import { ElegirProducto, FiltrosKardexFormulario } from './filtros-kardex';

type Parametros = Partial<
  Record<'productoId' | 'almacenId' | 'lote' | 'tipo' | 'desde' | 'hasta' | 'pagina', string>
>;

const formatoMomento = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Salidas con "−" y entradas con "+", como en las fichas de los documentos. */
const conSigno = (valor: string, formatear: (sinSigno: string) => string) =>
  valor.startsWith('-') ? `−${formatear(valor.slice(1))}` : `+${formatear(valor)}`;

const RUTAS_DOCUMENTO: Readonly<Record<MovimientoKardex['documento']['tipo'], string>> = {
  recepcion: '/recepciones',
  ajuste: '/ajustes',
  transferencia: '/transferencias',
  fraccionamiento: '/fraccionamientos',
  despacho: '/despachos',
};

export default async function Kardex({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;

  const parametros = await searchParams;
  const encabezado = (
    <Encabezado
      titulo="Kardex"
      descripcion="Cada entrada y salida de un producto, con el saldo que dejó. Lo más reciente primero."
    />
  );
  if (!parametros.productoId) {
    return (
      <>
        {encabezado}
        <Seccion titulo="Elige un producto">
          <ElegirProducto etiqueta="Producto" />
        </Seccion>
      </>
    );
  }

  const filtros = {
    productoId: parametros.productoId,
    almacenId: parametros.almacenId ?? '',
    lote: parametros.lote ?? '',
    tipo: parametros.tipo ?? '',
    desde: parametros.desde ?? '',
    hasta: parametros.hasta ?? '',
  };
  const [lista, almacenes] = await Promise.all([
    llamarApi(`/inventario/kardex?${consulta({ ...filtros, pagina: parametros.pagina })}`),
    almacenesParaFiltro(),
  ]);
  if (lista.estado === 401) redirect('/iniciar-sesion');
  if (lista.estado !== 200) {
    return (
      <>
        {encabezado}
        <Seccion titulo="Kardex">
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
          <div className="mt-4">
            <ElegirProducto etiqueta="Elegir otro producto" />
          </div>
        </Seccion>
      </>
    );
  }
  const datos = respuestaKardexSchema.parse(lista.cuerpo);
  const { producto } = datos;

  return (
    <>
      {encabezado}
      <Seccion titulo={`${producto.codigo} ${producto.descripcion} (${producto.unidad})`}>
        <div className="mb-4">
          <ElegirProducto etiqueta="Cambiar de producto" />
        </div>
        <FiltrosKardexFormulario key={consulta(filtros)} filtros={filtros} almacenes={almacenes} />
        <Lista datos={datos} filtros={filtros} />
      </Seccion>
    </>
  );
}

function Lista({ datos, filtros }: { datos: RespuestaKardex; filtros: Record<string, string> }) {
  if (datos.elementos.length === 0) {
    const conFiltros = Object.entries(filtros).some(
      ([clave, valor]) => clave !== 'productoId' && valor !== '',
    );
    return conFiltros ? (
      <Vacio titulo="Ningún movimiento coincide">Prueba con otros filtros.</Vacio>
    ) : (
      <Vacio titulo="Este producto todavía no tiene movimientos" />
    );
  }
  const unidad = datos.producto.unidad;
  const conCosto = datos.elementos.some((m) => m.costoUnitario !== null);
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Movimiento</TableHead>
            <TableHead>Documento</TableHead>
            <TableHead>Almacén</TableHead>
            <TableHead>Lote</TableHead>
            <TableHead className="text-right">Cantidad</TableHead>
            <TableHead className="text-right">Saldo del lote</TableHead>
            <TableHead className="text-right">Saldo total</TableHead>
            {conCosto && <TableHead className="text-right">Costo unitario</TableHead>}
            {conCosto && <TableHead className="text-right">Costo total</TableHead>}
            {conCosto && <TableHead className="text-right">Promedio</TableHead>}
            <TableHead>Usuario</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((m) => {
            const sale = m.cantidad.startsWith('-');
            return (
              <TableRow key={m.id}>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {formatoMomento.format(new Date(m.fecha))}
                </TableCell>
                <TableCell>
                  <div>{ETIQUETAS_TIPOS_MOVIMIENTO[m.tipo]}</div>
                  {m.motivo && <div className="text-xs text-muted-foreground">{m.motivo}</div>}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <Link
                    href={`${RUTAS_DOCUMENTO[m.documento.tipo]}/${m.documento.id}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {m.documento.numero}
                  </Link>
                </TableCell>
                <TableCell>{m.almacen.nombre}</TableCell>
                <TableCell className="font-medium">{m.lote.codigo}</TableCell>
                <TableCell
                  className={`text-right tabular-nums ${sale ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400'}`}
                >
                  {conSigno(m.cantidad, formatearCantidad)} {unidad}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatearCantidad(m.saldoLote)} {unidad}
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {formatearCantidad(m.saldoProducto)} {unidad}
                </TableCell>
                {conCosto && (
                  <TableCell className="text-right tabular-nums">
                    {m.costoUnitario ? formatearMonto(m.costoUnitario, 'PEN') : ''}
                  </TableCell>
                )}
                {conCosto && (
                  <TableCell className="text-right tabular-nums">
                    {m.costoTotal
                      ? conSigno(m.costoTotal, (monto) => formatearMonto(monto, 'PEN'))
                      : ''}
                  </TableCell>
                )}
                {conCosto && (
                  <TableCell className="text-right tabular-nums">
                    {m.costoPromedio ? formatearMonto(m.costoPromedio, 'PEN') : ''}
                  </TableCell>
                )}
                <TableCell className="text-muted-foreground">{m.usuario}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['movimiento', 'movimientos']}
        enlace={(pagina) =>
          `/inventario/kardex?${consulta({ ...filtros, pagina: String(pagina) })}`
        }
      />
    </>
  );
}
