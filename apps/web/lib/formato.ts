/** Día AAAA-MM-DD como se lee en Perú: "2026-12-23" → "23/12/2026". */
export function formatearDia(dia: string): string {
  const [anio, mes, diaDelMes] = dia.split('-');
  return `${diaDelMes ?? ''}/${mes ?? ''}/${anio ?? ''}`;
}
