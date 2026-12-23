import { llamarApiArchivo } from '@/lib/api';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PDF de una proforma. La web lo pide a la API con la sesión; la API revisa el permiso
 * y que la proforma sea de la empresa activa.
 */
export async function GET(
  pedido: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return new Response('Proforma no válida', { status: 404 });
  const respuesta = await llamarApiArchivo(`/proformas/${id}/pdf`);
  if (!respuesta) return Response.redirect(new URL('/iniciar-sesion', pedido.url));
  if (!respuesta.ok) {
    const mensaje =
      respuesta.status === 404
        ? 'Esa proforma no existe en esta empresa'
        : respuesta.status === 403
          ? 'No tienes permiso para ver proformas'
          : 'No se pudo generar el PDF. Vuelve a intentarlo';
    return new Response(mensaje, {
      status: respuesta.status,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  return new Response(respuesta.body, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': respuesta.headers.get('content-disposition') ?? 'inline',
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
