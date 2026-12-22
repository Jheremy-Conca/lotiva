/** Lee un campo de texto de un formulario. Si no viene o no es texto, devuelve ''. */
export function campoTexto(datos: FormData, nombre: string): string {
  const valor = datos.get(nombre);
  return typeof valor === 'string' ? valor : '';
}
