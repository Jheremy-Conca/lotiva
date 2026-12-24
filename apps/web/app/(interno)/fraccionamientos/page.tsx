import { respuestaFraccionamientosSchema, type RespuestaFraccionamientos } from '@lotiva/shared';
import { Scissors } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { BuscarFraccionamientos } from './fraccionamientos-cliente';
import { TablaFraccionamientos } from './tabla-fraccionamientos';

type Parametros = { busqueda?: string; pagina?: string };

export default async function Fraccionamientos({
  searchParams,
}: {
  searchParams: Promise<Parametros>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;
  const puedeFraccionar = sesion.permisos.includes('inventario.mover');

  const parametros = await searchParams;
  const busqueda = parametros.busqueda ?? '';
  const consulta = new URLSearchParams();
  if (busqueda) consulta.set('busqueda', busqueda);
  if (parametros.pagina) consulta.set('pagina', parametros.pagina);
  const lista = await llamarApi(`/fraccionamientos?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Fraccionamiento"
        descripcion="Envases armados con el contenido de un lote. El stock sigue en el mismo lote; solo sale la merma. Un error se corrige con un ajuste."
      >
        {puedeFraccionar && (
          <Button asChild>
            <Link href="/fraccionamientos/nuevo">
              <Scissors />
              Nuevo fraccionamiento
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de fraccionamientos">
        <BuscarFraccionamientos key={busqueda} busqueda={busqueda} />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={respuestaFraccionamientosSchema.parse(lista.cuerpo)}
            busqueda={busqueda}
            puedeFraccionar={puedeFraccionar}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  busqueda,
  puedeFraccionar,
}: {
  datos: RespuestaFraccionamientos;
  busqueda: string;
  puedeFraccionar: boolean;
}) {
  if (datos.elementos.length === 0) {
    return busqueda ? (
      <Vacio titulo="Ningún fraccionamiento coincide con la búsqueda">
        Prueba con otro número, producto o lote.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay fraccionamientos">
        {puedeFraccionar ? (
          <Link className="underline" href="/fraccionamientos/nuevo">
            Registra el primero
          </Link>
        ) : null}
      </Vacio>
    );
  }
  const enlace = (pagina: number) => {
    const parametros = new URLSearchParams({ pagina: String(pagina) });
    if (busqueda) parametros.set('busqueda', busqueda);
    return `/fraccionamientos?${parametros.toString()}`;
  };
  return (
    <>
      <TablaFraccionamientos elementos={datos.elementos} />
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['fraccionamiento', 'fraccionamientos']}
        enlace={enlace}
      />
    </>
  );
}
