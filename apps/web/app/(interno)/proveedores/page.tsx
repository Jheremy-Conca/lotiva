import {
  ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR,
  respuestaProveedoresSchema,
  type RespuestaProveedores,
} from '@lotiva/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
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
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { FiltrosProveedores } from './proveedores-cliente';

type Parametros = { busqueda?: string; estado?: string; pagina?: string };

export default async function Proveedores({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proveedores.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('proveedores.editar');

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    estado: parametros.estado ?? 'activos',
  };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const lista = await llamarApi(`/proveedores?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado titulo="Proveedores" descripcion="A quién le compra la empresa.">
        {puedeEditar && (
          <Button asChild>
            <Link href="/proveedores/nuevo">
              <Plus />
              Nuevo proveedor
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de proveedores">
        <FiltrosProveedores
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <TablaProveedores
            datos={respuestaProveedoresSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeEditar={puedeEditar}
          />
        )}
      </Seccion>
    </>
  );
}

function TablaProveedores({
  datos,
  filtros,
  puedeEditar,
}: {
  datos: RespuestaProveedores;
  filtros: Record<string, string>;
  puedeEditar: boolean;
}) {
  const filtrado = Boolean(filtros['busqueda'] || filtros['estado'] !== 'activos');
  if (datos.elementos.length === 0) {
    return filtrado ? (
      <Vacio titulo="Ningún proveedor coincide con la búsqueda">
        Prueba con otro nombre, documento o filtro.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay proveedores">
        {puedeEditar ? (
          <Link className="underline" href="/proveedores/nuevo">
            Registra el primero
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
    return `/proveedores?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Proveedor</TableHead>
            <TableHead>Documento</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((proveedor) => (
            <TableRow key={proveedor.id}>
              <TableCell className="font-medium">
                <Link className="hover:underline" href={`/proveedores/${proveedor.id}`}>
                  {proveedor.nombre}
                </Link>
              </TableCell>
              <TableCell className="tabular-nums">
                {ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[proveedor.tipoDocumento]}{' '}
                {proveedor.numeroDocumento}
              </TableCell>
              <TableCell>
                {proveedor.activo ? (
                  <Badge variant="secondary">Activo</Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    Desactivado
                  </Badge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['proveedor', 'proveedores']}
        enlace={enlace}
      />
    </>
  );
}
