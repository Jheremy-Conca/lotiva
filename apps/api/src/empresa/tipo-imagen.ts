export interface TipoImagen {
  tipo: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
}

function empiezaCon(datos: Uint8Array, firma: readonly number[], desde = 0): boolean {
  return firma.every((byte, i) => datos[desde + i] === byte);
}

const ascii = (texto: string) => Array.from(new TextEncoder().encode(texto));

/**
 * Reconoce el tipo de imagen por sus primeros bytes, no por el nombre ni por lo
 * que diga el navegador. Devuelve null si no es PNG, JPG ni WebP.
 */
export function detectarTipoImagen(datos: Uint8Array): TipoImagen | null {
  if (empiezaCon(datos, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { tipo: 'image/png', extension: 'png' };
  }
  if (empiezaCon(datos, [0xff, 0xd8, 0xff])) return { tipo: 'image/jpeg', extension: 'jpg' };
  if (empiezaCon(datos, ascii('RIFF')) && empiezaCon(datos, ascii('WEBP'), 8)) {
    return { tipo: 'image/webp', extension: 'webp' };
  }
  return null;
}
