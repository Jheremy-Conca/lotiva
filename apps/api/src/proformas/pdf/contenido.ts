import {
  ETIQUETAS_TIPOS_DOCUMENTO,
  SIMBOLOS_MONEDAS,
  formatearCantidad,
  montoEnLetras,
  normalizarCantidad,
  tieneDescuento,
  type EstadoProforma,
  type Proforma,
  type Unidad,
} from '@lotiva/shared';

/** Lo que se imprime en el PDF, ya en textos. El dibujo está en dibujar.ts. */
export interface ContenidoPdf {
  empresa: {
    razonSocial: string;
    nombreComercial: string | null;
    ruc: string;
    direccion: string | null;
    textoEncabezado: string | null;
  };
  numero: string;
  /** Texto grande y tenue en diagonal cuando la proforma no se puede enviar al cliente. */
  marcaDeAgua: string | null;
  cliente: { etiquetaDocumento: string; documento: string; nombre: string; direccion: string };
  datos: [string, string][];
  lineas: {
    codigo: string;
    descripcion: string;
    unidad: string;
    cantidad: string;
    precio: string;
    importe: string;
  }[];
  totalEnLetras: string;
  totales: [string, string][];
  simbolo: string;
  textoPie: string | null;
}

const NOMBRES_UNIDADES: Readonly<Record<Unidad, string>> = {
  g: 'GRAMO',
  kg: 'KILOGRAMO',
  ml: 'MILILITRO',
  L: 'LITRO',
  unidad: 'UNIDAD',
};

const MONEDAS = { PEN: 'SOLES', USD: 'DÓLARES AMERICANOS' } as const;

/** Estados en que el PDF lleva marca de agua: todavía no emitida, o anulada. */
const MARCAS: Partial<Record<EstadoProforma, string>> = {
  borrador: 'BORRADOR – NO VÁLIDA',
  anulada: 'ANULADA',
};

/** Número con al menos 2 decimales y separador de miles: "0.5" → "0.50", "1500" → "1,500.00". */
export function conDecimales(valor: string): string {
  const [enteros = '0', decimales = ''] = normalizarCantidad(valor).split('.');
  return formatearCantidad(`${enteros}.${decimales.padEnd(2, '0')}`);
}

/** "2026-12-23" → "23/12/2026". */
const dia = (valor: string) => valor.split('-').reverse().join('/');

export function armarContenido(
  proforma: Proforma,
  empresa: ContenidoPdf['empresa'],
  textoPie: string | null,
): ContenidoPdf {
  const tipo = proforma.cliente.tipoDocumento;
  const etiquetas: Readonly<Record<string, string | undefined>> = ETIQUETAS_TIPOS_DOCUMENTO;
  const tasa = normalizarCantidad(proforma.tasaIgv);
  const datos: [string, string][] = [
    ['F. EMISIÓN', dia(proforma.fechaEmision)],
    ['F. VENCIMIENTO', dia(proforma.fechaVencimiento)],
    ['MONEDA', MONEDAS[proforma.moneda]],
  ];
  if (proforma.tipoCambio) datos.push(['T. CAMBIO', conDecimales(proforma.tipoCambio)]);
  if (proforma.condicionPago) datos.push(['COND. PAGO', proforma.condicionPago]);
  datos.push(['VENDEDOR', proforma.vendedor.nombre]);

  return {
    empresa,
    numero: proforma.numero.replace('-', ' - '),
    marcaDeAgua: MARCAS[proforma.estado] ?? null,
    cliente: {
      etiquetaDocumento: etiquetas[tipo] ?? tipo.toUpperCase(),
      documento: proforma.cliente.numeroDocumento,
      nombre: proforma.cliente.nombre,
      direccion: proforma.cliente.direccion ?? '—',
    },
    datos,
    lineas: proforma.lineas.map((linea) => ({
      codigo: linea.codigo,
      // El descuento va debajo de la descripción; el valor de venta ya lo tiene restado.
      descripcion: tieneDescuento(linea.descuento)
        ? `${linea.descripcion}\nDscto. ${linea.descuento} %: -${conDecimales(linea.descuentoMonto)}`
        : linea.descripcion,
      unidad: NOMBRES_UNIDADES[linea.unidad],
      cantidad: conDecimales(linea.cantidad),
      precio: conDecimales(linea.precio),
      importe: conDecimales(linea.importe),
    })),
    totalEnLetras: montoEnLetras(proforma.total, proforma.moneda),
    totales: [
      ...(tieneDescuento(proforma.descuentos)
        ? ([['DESCUENTOS', `-${conDecimales(proforma.descuentos)}`]] as [string, string][])
        : []),
      ['GRAVADO', conDecimales(proforma.gravado)],
      [`IGV ${tasa} %`, conDecimales(proforma.igv)],
      ['TOTAL', conDecimales(proforma.total)],
    ],
    simbolo: SIMBOLOS_MONEDAS[proforma.moneda],
    textoPie,
  };
}
