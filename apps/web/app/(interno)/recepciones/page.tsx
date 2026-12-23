import { respuestaRecepcionesSchema, type RespuestaRecepciones } from '@lotiva/shared';
import { PackagePlus } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso, Vacio } from '../../componentes/marco';
import { Paginacion } from '../../componentes/paginacion';
import { Aviso } from '../../componentes/ui';
import { FiltrosRecepciones } from './recepciones-cliente';
import { TablaRecepciones } from './tabla-recepciones';

type Parametros = { busqueda?: string; estado?: string; pagina?: string };

export default async function Recepciones({ searchParams }: { searchParams: Promise<Parametros> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('inventario.ver')) return <SinPermiso />;
  const puedeRecibir = sesion.permisos.includes('inventario.mover');

  const parametros = await searchParams;
  const filtros = { busqueda: parametros.busqueda ?? '', estado: parametros.estado ?? '' };
  const consulta = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...filtros, pagina: parametros.pagina ?? '' })) {
    if (valor) consulta.set(clave, valor);
  }
  const lista = await llamarApi(`/recepciones?${consulta.toString()}`);
  if (lista.estado === 401) redirect('/iniciar-sesion');

  return (
    <>
      <Encabezado
        titulo="Recepciones"
        descripcion="Lo que llegó de cada orden de compra. Al registrarla, el stock sube por lote."
      >
        {puedeRecibir && (
          <Button asChild>
            <Link href="/recepciones/nueva">
              <PackagePlus />
              Recibir compra
            </Link>
          </Button>
        )}
      </Encabezado>
      <Seccion titulo="Lista de recepciones">
        <FiltrosRecepciones
          // Al cambiar la dirección (atrás, adelante) se vuelve a montar con sus valores.
          key={consulta.toString()}
          filtros={filtros}
        />
        {lista.estado !== 200 ? (
          <Aviso tipo="error">{mensajeDeError(lista.cuerpo)}</Aviso>
        ) : (
          <Lista
            datos={respuestaRecepcionesSchema.parse(lista.cuerpo)}
            filtros={filtros}
            puedeRecibir={puedeRecibir}
          />
        )}
      </Seccion>
    </>
  );
}

function Lista({
  datos,
  filtros,
  puedeRecibir,
}: {
  datos: RespuestaRecepciones;
  filtros: Record<string, string>;
  puedeRecibir: boolean;
}) {
  if (datos.elementos.length === 0) {
    return Object.values(filtros).some(Boolean) ? (
      <Vacio titulo="Ninguna recepción coincide con la búsqueda">
        Prueba con otro número, proveedor, factura o estado.
      </Vacio>
    ) : (
      <Vacio titulo="Todavía no hay recepciones">
        {puedeRecibir ? (
          <Link className="underline" href="/recepciones/nueva">
            Recibe la primera compra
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
    return `/recepciones?${parametros.toString()}`;
  };
  return (
    <>
      <TablaRecepciones elementos={datos.elementos} />
      <Paginacion
        total={datos.total}
        pagina={datos.pagina}
        porPagina={datos.porPagina}
        unidad={['recepción', 'recepciones']}
        enlace={enlace}
      />
    </>
  );
}
