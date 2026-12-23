import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  respuestaClientesSchema,
  respuestaVendedoresSchema,
  type RespuestaClientes,
} from '@lotiva/shared';
import { FileSpreadsheet, Plus } from 'lucide-react';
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
import { FiltrosClientes } from './clientes-cliente';

type Parametros = { busqueda?: string; vendedorId?: string; estado?: string; pagina?: string };

export default async function Clientes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('clientes.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('clientes.editar');
  const puedeImportar = puedeEditar && sesion.permisos.includes('importaciones.usar');

  const parametros = await searchParams;
  const filtros = {
    busqueda: parametros.busqueda ?? '',
    vendedorId: parametros.vendedorId ?? '',
    estado: parametros.estado ?? 'activos',
  };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const [lista, vendedores] = await Promise.all([
    llamarApi(`/clientes?${consulta.toString()}`),
    llamarApi('/clientes/vendedores'),
  ]);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado titulo="Clientes" descripcion="Clientes de la empresa, con sus contactos.">
        <div className="flex flex-wrap gap-2">
          {puedeImportar && (
            <Button variant="outline" asChild>
              <Link href="/clientes/importar">
                <FileSpreadsheet />
                Importar desde Excel
              </Link>
            </Button>
          )}
          {puedeEditar && (
            <Button asChild>
              <Link href="/clientes/nuevo">
                <Plus />
                Nuevo cliente
              </Link>
            </Button>
          )}
        </div>
      </Encabezado>
      <Seccion titulo="Lista de clientes">
        <FiltrosClientes
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
          vendedores={
            vendedores.estado === 200 ? respuestaVendedoresSchema.parse(vendedores.cuerpo) : []
          }
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <TablaClientes
            datos={respuestaClientesSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeEditar={puedeEditar}
          />
        )}
      </Seccion>
    </>
  );
}

function TablaClientes({
  datos,
  filtros,
  puedeEditar,
}: {
  datos: RespuestaClientes;
  filtros: Record<string, string>;
  puedeEditar: boolean;
}) {
  const filtrado = Boolean(
    filtros['busqueda'] || filtros['vendedorId'] || filtros['estado'] !== 'activos',
  );
  if (datos.elementos.length === 0) {
    return filtrado ? (
      <Vacio titulo="Ningún cliente coincide con la búsqueda">
        Prueba con otro nombre, documento o filtro.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay clientes">
        {puedeEditar ? (
          <Link className="underline" href="/clientes/nuevo">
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
    return `/clientes?${parametros.toString()}`;
  };

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cliente</TableHead>
            <TableHead>Documento</TableHead>
            <TableHead>Vendedor</TableHead>
            <TableHead>Estado</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {datos.elementos.map((cliente) => (
            <TableRow key={cliente.id}>
              <TableCell className="font-medium">
                <Link className="hover:underline" href={`/clientes/${cliente.id}`}>
                  {cliente.nombre}
                </Link>
              </TableCell>
              <TableCell className="tabular-nums">
                {ETIQUETAS_TIPOS_DOCUMENTO[cliente.tipoDocumento]} {cliente.numeroDocumento}
              </TableCell>
              <TableCell>
                {cliente.vendedor?.nombre ?? (
                  <span className="text-muted-foreground">Sin asignar</span>
                )}
              </TableCell>
              <TableCell>
                {cliente.activo ? (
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
        unidad={['cliente', 'clientes']}
        enlace={enlace}
      />
    </>
  );
}
