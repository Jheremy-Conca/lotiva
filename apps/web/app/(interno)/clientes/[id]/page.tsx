import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  clienteSchema,
  respuestaVendedoresSchema,
  type Cliente,
} from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { EstadoCliente } from '../clientes-cliente';
import { FormularioCliente } from '../formulario-cliente';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FichaCliente({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('clientes.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('clientes.editar');

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [respuesta, vendedores] = await Promise.all([
    llamarApi(`/clientes/${id}`),
    puedeEditar ? llamarApi('/clientes/vendedores') : Promise.resolve(null),
  ]);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Cliente" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const cliente = clienteSchema.parse(respuesta.cuerpo);

  return (
    <>
      <Encabezado
        titulo={cliente.nombre}
        descripcion={`${ETIQUETAS_TIPOS_DOCUMENTO[cliente.tipoDocumento]} ${cliente.numeroDocumento}`}
      >
        <div className="flex items-center gap-3">
          {!cliente.activo && (
            <Badge variant="outline" className="text-muted-foreground">
              Desactivado
            </Badge>
          )}
          {puedeEditar && <EstadoCliente cliente={cliente} />}
        </div>
      </Encabezado>
      {puedeEditar && vendedores?.estado === 200 ? (
        <FormularioCliente
          // Tras guardar, se vuelve a montar con los datos guardados.
          key={JSON.stringify(cliente)}
          cliente={cliente}
          vendedores={respuestaVendedoresSchema.parse(vendedores.cuerpo)}
        />
      ) : (
        <SoloLectura cliente={cliente} />
      )}
    </>
  );
}

/** Para quien solo puede ver clientes. */
function SoloLectura({ cliente }: { cliente: Cliente }) {
  const vacio = <span className="text-muted-foreground">—</span>;
  return (
    <div className="grid gap-6">
      <Seccion titulo="Datos del cliente">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Dirección</dt>
          <dd>{cliente.direccion ?? vacio}</dd>
          <dt className="text-muted-foreground">Vendedor asignado</dt>
          <dd>{cliente.vendedor?.nombre ?? 'Sin asignar'}</dd>
          <dt className="text-muted-foreground">Notas</dt>
          <dd className="whitespace-pre-line">{cliente.notas ?? vacio}</dd>
        </dl>
      </Seccion>
      <Seccion titulo="Contactos">
        {cliente.contactos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin contactos.</p>
        ) : (
          <ul className="grid gap-2 text-sm">
            {cliente.contactos.map((contacto) => (
              <li key={contacto.id}>
                <span className="font-medium">{contacto.nombre}</span>
                {[contacto.telefono, contacto.correo]
                  .filter(Boolean)
                  .map((dato) => ` · ${String(dato)}`)
                  .join('')}
              </li>
            ))}
          </ul>
        )}
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/clientes">Volver a clientes</Link>
        </Button>
      </div>
    </div>
  );
}
