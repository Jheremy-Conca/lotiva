import { formatearMonto, respuestaProformasSchema, type RespuestaProformas } from '@lotiva/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { formatearDia } from '@/lib/formato';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { EstadoProformaInsignia } from './estado-proforma';
import { FiltrosProformas } from './proformas-cliente';

type Parametros = {
  busqueda?: string;
  estado?: string;
  vendedorId?: string;
  desde?: string;
  hasta?: string;
  pagina?: string;
};

export default async function Proformas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proformas.ver')) return <SinPermiso />;
  const puedeCrear = sesion.permisos.includes('proformas.crear');

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    estado: parametros.estado ?? '',
    vendedorId: parametros.vendedorId ?? '',
    desde: parametros.desde ?? '',
    hasta: parametros.hasta ?? '',
  };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const lista = await llamarApi(`/proformas?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');
  const datos = lista.estado === 200 ? respuestaProformasSchema.parse(lista.cuerpo) : null;

  return (
    <>
      <Encabezado
        titulo="Proformas"
        descripcion="Proformas de la empresa, de todos los vendedores."
      >
        {puedeCrear && (
          <Button asChild>
            <Link href="/proformas/nueva">
              <Plus />
              Nueva proforma
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de proformas">
        <FiltrosProformas
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
          vendedores={datos?.vendedores ?? []}
        />
        {!datos ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <TablaProformas datos={datos} filtros={filtros} puedeCrear={puedeCrear} />
        )}
      </Seccion>
    </>
  );
}

function TablaProformas({
  datos,
  filtros,
  puedeCrear,
}: {
  datos: RespuestaProformas;
  filtros: Record<string, string>;
  puedeCrear: boolean;
}) {
  const filtrado = Object.values(filtros).some(Boolean);
  if (datos.elementos.length === 0) {
    return filtrado ? (
      <Vacio titulo="Ninguna proforma coincide con la búsqueda">
        Prueba con otro número, cliente o filtro.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay proformas">
        {puedeCrear ? (
          <Link className="underline" href="/proformas/nueva">
            Crea la primera
          </Link>
        ) : null}
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) parametros.set(clave, valor);
    }
    return `/proformas?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Número</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Vendedor</TableHead>
            <TableHead>Emisión</TableHead>
            <TableHead>Vence</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((proforma) => (
            <TableRow key={proforma.id}>
              <TableCell className="font-medium tabular-nums">
                <Link className="hover:underline" href={`/proformas/${proforma.id}`}>
                  {proforma.numero}
                </Link>
              </TableCell>
              <TableCell className="max-w-64 truncate">{proforma.cliente.nombre}</TableCell>
              <TableCell>{proforma.vendedor.nombre}</TableCell>
              <TableCell className="tabular-nums">{formatearDia(proforma.fechaEmision)}</TableCell>
              <TableCell className="tabular-nums">
                {formatearDia(proforma.fechaVencimiento)}
              </TableCell>
              <TableCell>
                <EstadoProformaInsignia estado={proforma.estado} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatearMonto(proforma.total, proforma.moneda)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['proforma', 'proformas']}
        enlace={enlace}
      />
    </>
  );
}
