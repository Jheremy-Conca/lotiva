import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  OPCIONES_VENTAS_INICIALES,
  clienteSchema,
  configuracionProformasSchema,
  opcionesVentasSchema,
} from '@lotiva/shared';
import { redirect } from 'next/navigation';
import { llamarApi, mensajeDeError } from '@/lib/api';
import { sesionDePagina } from '@/lib/sesion';
import { Encabezado, SinPermiso } from '../../../componentes/marco';
import { Aviso } from '../../../componentes/ui';
import { FormularioProforma, type ClienteElegido } from '../formulario-proforma';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Con `?clienteId=` (al cotizar desde una solicitud) el cliente ya viene elegido. */
export default async function NuevaProforma({
  searchParams,
}: {
  searchParams: Promise<{ clienteId?: string }>;
}) {
  const sesion = await sesionDePagina();
  if (!sesion) return null;
  if (!sesion.empresaActiva) redirect('/');
  if (!sesion.permisos.includes('proformas.crear')) return <SinPermiso />;

  const { clienteId } = await searchParams;
  const [{ estado, cuerpo }, ventas, cliente] = await Promise.all([
    llamarApi('/proformas/configuracion'),
    llamarApi('/empresa/ventas'),
    clienteId && UUID.test(clienteId) ? llamarApi(`/clientes/${clienteId}`) : null,
  ]);
  if (estado === 401) redirect('/iniciar-sesion');
  let clienteInicial: ClienteElegido | undefined;
  if (cliente?.estado === 200) {
    const datos = clienteSchema.parse(cliente.cuerpo);
    if (datos.activo) {
      clienteInicial = {
        id: datos.id,
        nombre: datos.nombre,
        documento: `${ETIQUETAS_TIPOS_DOCUMENTO[datos.tipoDocumento]} ${datos.numeroDocumento}`,
      };
    }
  }

  return (
    <>
      <Encabezado
        titulo="Nueva proforma"
        descripcion="Se guarda como borrador. El número y la fecha de emisión se asignan al guardar."
      />
      {estado !== 200 ? (
        <Aviso tipo="error">{mensajeDeError(cuerpo)}</Aviso>
      ) : (
        <FormularioProforma
          configuracion={configuracionProformasSchema.parse(cuerpo)}
          verStock={sesion.permisos.includes('inventario.ver')}
          topeDescuento={
            ventas.estado === 200
              ? opcionesVentasSchema.parse(ventas.cuerpo).topeDescuento
              : OPCIONES_VENTAS_INICIALES.topeDescuento
          }
          {...(clienteInicial ? { clienteInicial } : {})}
        />
      )}
    </>
  );
}
