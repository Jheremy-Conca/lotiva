import { TIPOS_IMPORTACION } from '@lotiva/shared';
import { llamarApiArchivo } from '@/lib/api';

/** Plantilla de Excel para importar. La API comprueba el permiso. */
export async function GET(
  _peticion: Request,
  { params }: { params: Promise<{ tipo: string }> },
): Promise<Response> {
  const { tipo } = await params;
  if (!(TIPOS_IMPORTACION as readonly string[]).includes(tipo)) {
    return new Response(null, { status: 404 });
  }
  const respuesta = await llamarApiArchivo(`/importaciones/${tipo}/plantilla`);
  if (!respuesta?.ok) return new Response(null, { status: respuesta?.status ?? 401 });
  return new Response(respuesta.body, {
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'content-disposition': `attachment; filename="plantilla-${tipo}.xlsx"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
