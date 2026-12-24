import { respuestaTransferenciasSchema, type RespuestaTransferencias } from '@lotiva/shared';
import { ArrowLeftRight } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { BuscarTransferencias } from './transferencias-cliente';
import { TablaTransferencias } from './tabla-transferencias';

type Parametros = { busqueda?: string; pagina?: string };

export default async function Transferencias({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;
  const puedeTransferir = sesion.permisos.includes('inventario.mover');

  const parametros = await searchParams;
  const busqueda = parametros.busqueda ?? '';
  const consulta = new URLSearchParams();
  if (busqueda) consulta.set('busqueda', busqueda);
  if (parametros.pagina) consulta.set('pagina', parametros.pagina);
  const lista = await llamarApi(`/transferencias?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Transferencias"
        descripcion="Pasan lotes de un almacén a otro, con su vencimiento y sin cambiar el costo. Un error se corrige con otra transferencia de vuelta."
      >
        {puedeTransferir && (
          <Button asChild>
            <Link href="/transferencias/nueva">
              <ArrowLeftRight />
              Nueva transferencia
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de transferencias">
        <BuscarTransferencias key={busqueda} busqueda={busqueda} />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={respuestaTransferenciasSchema.parse(lista.cuerpo)}
            busqueda={busqueda}
            puedeTransferir={puedeTransferir}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  busqueda,
  puedeTransferir,
}: {
  datos: RespuestaTransferencias;
  busqueda: string;
  puedeTransferir: boolean;
}) {
  if (datos.elementos.length === 0) {
    return busqueda ? (
      <Vacio titulo="Ninguna transferencia coincide con la búsqueda">
        Prueba con otro número o nota.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay transferencias">
        {puedeTransferir ? (
          <Link className="underline" href="/transferencias/nueva">
            Registra la primera
          </Link>
        ) : null}
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    return `/transferencias?${parametros.toString()}`;
  };
  return (
    <>
      <TablaTransferencias elementos={datos.elementos} />
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['transferencia', 'transferencias']}
        enlace={enlace}
      />
    </>
  );
}
