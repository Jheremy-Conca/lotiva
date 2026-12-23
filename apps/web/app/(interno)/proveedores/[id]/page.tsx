import {
  ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR,
  proveedorSchema,
  type Proveedor,
} from '@lotiva/shared';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, Seccion, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioProveedor } from '../formulario-proveedor';
import { EstadoProveedor } from '../proveedores-cliente';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FichaProveedor({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proveedores.ver')) return <SinPermiso />;
  const puedeEditar = sesion.permisos.includes('proveedores.editar');

  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const respuesta = await llamarApi(`/proveedores/${id}`);
  if (respuesta.estado === 401) redirect('/iniciar-sesion');
  if (respuesta.estado === 404) notFound();
  if (respuesta.estado !== 200) {
    return (
      <>
        <Encabezado titulo="Proveedor" />
        <Aviso tipo="error">{mensajeDeError(respuesta.cuerpo)}</Aviso>
      </>
    );
  }
  const proveedor = proveedorSchema.parse(respuesta.cuerpo);

  return (
    <>
      <Encabezado
        titulo={proveedor.nombre}
        descripcion={`${ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[proveedor.tipoDocumento]} ${proveedor.numeroDocumento}`}
      >
        <div className="flex items-center gap-3">
          {!proveedor.activo && (
            <Badge variant="outline" className="text-muted-foreground">
              Desactivado
            </Badge>
          )}
          {puedeEditar && <EstadoProveedor proveedor={proveedor} />}
        </div>
      </Encabezado>
      {puedeEditar ? (
        <FormularioProveedor
          // Tras guardar, se vuelve a montar con los datos guardados.
          key={JSON.stringify(proveedor)}
          proveedor={proveedor}
        />
      ) : (
        <SoloLectura proveedor={proveedor} />
      )}
    </>
  );
}

/** Para quien solo puede ver proveedores. */
function SoloLectura({ proveedor }: { proveedor: Proveedor }) {
  const vacio = <span className="text-muted-foreground">—</span>;
  return (
    <div className="grid gap-6">
      <Seccion titulo="Datos del proveedor">
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Dirección</dt>
          <dd>{proveedor.direccion ?? vacio}</dd>
          <dt className="text-muted-foreground">Contacto</dt>
          <dd>{proveedor.contacto ?? vacio}</dd>
          <dt className="text-muted-foreground">Teléfono</dt>
          <dd>{proveedor.telefono ?? vacio}</dd>
          <dt className="text-muted-foreground">Correo</dt>
          <dd>{proveedor.correo ?? vacio}</dd>
          <dt className="text-muted-foreground">Notas</dt>
          <dd className="whitespace-pre-line">{proveedor.notas ?? vacio}</dd>
        </dl>
      </Seccion>
      <div>
        <Button variant="ghost" asChild>
          <Link href="/proveedores">Volver a proveedores</Link>
        </Button>
      </div>
    </div>
  );
}
