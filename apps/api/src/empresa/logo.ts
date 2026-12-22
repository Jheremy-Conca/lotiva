/** El id del logo es el nombre de su archivo, sin la extensión: cambia con cada logo nuevo. */
export function idDeLogo(ruta: string | null): string | null {
  if (!ruta) return null;
  const archivo = ruta.slice(ruta.lastIndexOf('/') + 1);
  const punto = archivo.lastIndexOf('.');
  return punto === -1 ? archivo : archivo.slice(0, punto);
}
