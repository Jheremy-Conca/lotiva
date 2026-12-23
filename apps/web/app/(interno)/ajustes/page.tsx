import { respuestaAjustesSchema, type RespuestaAjustes } from '@lotiva/shared';
import { ClipboardPen } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { FiltrosAjustes } from './ajustes-cliente';
import { TablaAjustes } from './tabla-ajustes';

type Parametros = { busqueda?: string; tipo?: string; pagina?: string };

export default async function Ajustes({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;
  const puedeAjustar = sesion.permisos.includes('inventario.mover');

  const parametros = await searchParams;
  const filtros = { busqueda: parametros.busqueda ?? '', tipo: parametros.tipo ?? '' };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const lista = await llamarApi(`/ajustes?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Ajustes de stock"
        descripcion="Inventario inicial, entradas, salidas y merma, cada uno con su motivo. Un error se corrige con otro ajuste."
      >
        {puedeAjustar && (
          <Button asChild>
            <Link href="/ajustes/nuevo">
              <ClipboardPen />
              Nuevo ajuste
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de ajustes">
        <FiltrosAjustes key={consulta.toString()} filtros={filtros} />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={respuestaAjustesSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeAjustar={puedeAjustar}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  filtros,
  puedeAjustar,
}: {
  datos: RespuestaAjustes;
  filtros: Record<string, string>;
  puedeAjustar: boolean;
}) {
  if (datos.elementos.length === 0) {
    return Object.values(filtros).some(Boolean) ? (
      <Vacio titulo="Ningún ajuste coincide con la búsqueda">
        Prueba con otro número, motivo o tipo.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay ajustes">
        {puedeAjustar ? (
          <Link className="underline" href="/ajustes/nuevo">
            Registra el inventario inicial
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
    return `/ajustes?${parametros.toString()}`;
  };
  return (
    <>
      <TablaAjustes elementos={datos.elementos} />
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['ajuste', 'ajustes']}
        enlace={enlace}
      />
    </>
  );
}
