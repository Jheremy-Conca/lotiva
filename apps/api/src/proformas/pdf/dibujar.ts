import PDFDocument from 'pdfkit';
import type { ContenidoPdf } from './contenido.js';

// A4 en puntos, con márgenes de 1.25 cm.
const ANCHO = 595.28;
const ALTO = 841.89;
const MARGEN = 36;
const UTIL = ANCHO - MARGEN * 2;
const PIE_PAGINA = 24;

const COLOR = '#0f4c5c';
const GRIS = '#5b6470';
const LINEA = '#c9d1d9';

/** Columnas de la tabla: título, ancho y alineación. La descripción toma el resto. */
const COLUMNAS = [
  { titulo: 'CÓDIGO', ancho: 62, alinear: 'left' },
  { titulo: 'DESCRIPCIÓN', ancho: 0, alinear: 'left' },
  { titulo: 'UNIDAD', ancho: 72, alinear: 'left' },
  { titulo: 'CANT.', ancho: 62, alinear: 'right' },
  { titulo: 'V. UNIT.', ancho: 66, alinear: 'right' },
  { titulo: 'V. VENTA', ancho: 72, alinear: 'right' },
] as const;
const ANCHO_DESCRIPCION = UTIL - COLUMNAS.reduce((suma, c) => suma + c.ancho, 0);
const anchos = COLUMNAS.map((c) => (c.ancho === 0 ? ANCHO_DESCRIPCION : c.ancho));
const RELLENO = 4;

type Documento = PDFKit.PDFDocument;

/** Dibuja la proforma en A4 y devuelve el PDF. El logo solo si es PNG o JPG. */
export async function dibujarPdf(
  contenido: ContenidoPdf,
  logo: Uint8Array | null,
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGEN,
    bufferPages: true,
    info: { Title: `Proforma ${contenido.numero}`, Author: contenido.empresa.razonSocial },
  });
  const partes: Buffer[] = [];
  doc.on('data', (parte: Buffer) => partes.push(parte));
  const terminado = new Promise<Buffer>((listo, fallo) => {
    doc.on('end', () => {
      listo(Buffer.concat(partes));
    });
    doc.on('error', fallo);
  });

  let y = encabezado(doc, contenido, logo);
  y = datosCliente(doc, contenido, y + 12);
  y = tabla(doc, contenido, y + 12);
  totales(doc, contenido, y);
  marcasYPaginas(doc, contenido);
  doc.end();
  return terminado;
}

function encabezado(doc: Documento, c: ContenidoPdf, logo: Uint8Array | null): number {
  const anchoCaja = 170;
  const xCaja = ANCHO - MARGEN - anchoCaja;
  let x = MARGEN;
  if (logo) {
    try {
      doc.image(Buffer.from(logo), MARGEN, MARGEN, { fit: [70, 70] });
      x += 80;
    } catch {
      // Un logo que no se puede leer no impide el PDF.
    }
  }
  const anchoTexto = xCaja - x - 12;
  doc.fillColor('black').font('Helvetica-Bold').fontSize(12);
  doc.text(c.empresa.razonSocial, x, MARGEN, { width: anchoTexto });
  doc.font('Helvetica').fontSize(8.5).fillColor(GRIS);
  if (c.empresa.nombreComercial) doc.text(c.empresa.nombreComercial, { width: anchoTexto });
  doc.text(`RUC ${c.empresa.ruc}`, { width: anchoTexto });
  if (c.empresa.direccion) doc.text(c.empresa.direccion, { width: anchoTexto });
  if (c.empresa.textoEncabezado) {
    doc.moveDown(0.3).text(c.empresa.textoEncabezado, { width: anchoTexto });
  }
  const finTexto = doc.y;

  // Caja con el tipo de documento y el número.
  doc.lineWidth(1).roundedRect(xCaja, MARGEN, anchoCaja, 58, 4).stroke(COLOR);
  doc.rect(xCaja, MARGEN, anchoCaja, 24).fill(COLOR);
  doc.fillColor('white').font('Helvetica-Bold').fontSize(13);
  doc.text('PROFORMA', xCaja, MARGEN + 6, { width: anchoCaja, align: 'center' });
  doc.fillColor('black').fontSize(13);
  doc.text(c.numero, xCaja, MARGEN + 33, { width: anchoCaja, align: 'center' });

  return Math.max(finTexto, MARGEN + 70, logo ? MARGEN + 70 : 0);
}

function datosCliente(doc: Documento, c: ContenidoPdf, y: number): number {
  const anchoDerecha = 190;
  const xDerecha = ANCHO - MARGEN - anchoDerecha;
  const anchoIzquierda = xDerecha - MARGEN - 12;
  const fila = (x: number, yFila: number, nombre: string, valor: string, ancho: number) => {
    const etiqueta = x === MARGEN ? 70 : 84;
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('black');
    doc.text(nombre, x, yFila, { width: etiqueta });
    doc.font('Helvetica');
    doc.text(valor, x + etiqueta, yFila, { width: ancho - etiqueta });
    return Math.max(doc.y, yFila + 11) + 2;
  };

  doc
    .moveTo(MARGEN, y)
    .lineTo(ANCHO - MARGEN, y)
    .lineWidth(0.5)
    .stroke(LINEA);
  let izquierda = y + 6;
  izquierda = fila(
    MARGEN,
    izquierda,
    c.cliente.etiquetaDocumento,
    c.cliente.documento,
    anchoIzquierda,
  );
  izquierda = fila(MARGEN, izquierda, 'CLIENTE', c.cliente.nombre, anchoIzquierda);
  izquierda = fila(MARGEN, izquierda, 'DIRECCIÓN', c.cliente.direccion, anchoIzquierda);

  let derecha = y + 6;
  for (const [nombre, valor] of c.datos) {
    derecha = fila(xDerecha, derecha, nombre, valor, anchoDerecha);
  }
  return Math.max(izquierda, derecha);
}

function cabeceraTabla(doc: Documento, y: number): number {
  doc.rect(MARGEN, y, UTIL, 16).fill(COLOR);
  doc.fillColor('white').font('Helvetica-Bold').fontSize(8);
  let x = MARGEN;
  COLUMNAS.forEach((columna, i) => {
    const ancho = anchos[i] ?? 0;
    doc.text(columna.titulo, x + RELLENO, y + 4.5, {
      width: ancho - RELLENO * 2,
      align: columna.alinear,
    });
    x += ancho;
  });
  return y + 16;
}

/** Filas de productos. Si no entran, sigue en otra hoja con la cabecera repetida. */
function tabla(doc: Documento, c: ContenidoPdf, inicio: number): number {
  const limite = ALTO - MARGEN - PIE_PAGINA;
  let y = cabeceraTabla(doc, inicio);
  doc.font('Helvetica').fontSize(8).fillColor('black');
  for (const linea of c.lineas) {
    const valores = [
      linea.codigo,
      linea.descripcion,
      linea.unidad,
      linea.cantidad,
      linea.precio,
      linea.importe,
    ];
    const alto =
      Math.max(
        ...valores.map((valor, i) =>
          doc.heightOfString(valor, { width: (anchos[i] ?? 0) - RELLENO * 2 }),
        ),
      ) + 6;
    if (y + alto > limite) {
      doc.addPage();
      y = cabeceraTabla(doc, MARGEN);
      doc.font('Helvetica').fontSize(8).fillColor('black');
    }
    let x = MARGEN;
    valores.forEach((valor, i) => {
      const ancho = anchos[i] ?? 0;
      doc.text(valor, x + RELLENO, y + 3, {
        width: ancho - RELLENO * 2,
        align: COLUMNAS[i]?.alinear ?? 'left',
      });
      x += ancho;
    });
    y += alto;
    doc
      .moveTo(MARGEN, y)
      .lineTo(ANCHO - MARGEN, y)
      .lineWidth(0.3)
      .stroke(LINEA);
  }
  return y;
}

function totales(doc: Documento, c: ContenidoPdf, inicio: number): void {
  const altoPie = c.textoPie
    ? doc.font('Helvetica').fontSize(8).heightOfString(c.textoPie, { width: UTIL }) + 14
    : 0;
  const alto = 52 + altoPie;
  let y = inicio + 8;
  if (y + alto > ALTO - MARGEN - PIE_PAGINA) {
    doc.addPage();
    y = MARGEN;
  }
  const anchoTotales = 200;
  const xTotales = ANCHO - MARGEN - anchoTotales;

  // Total en letras a la izquierda.
  doc
    .lineWidth(0.8)
    .rect(MARGEN, y, xTotales - MARGEN - 8, 46)
    .stroke(COLOR);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('black');
  doc.text(`SON: ${c.totalEnLetras}`, MARGEN + 6, y + 8, { width: xTotales - MARGEN - 20 });

  // Gravado, IGV y total a la derecha.
  let yTotal = y;
  c.totales.forEach(([nombre, valor], i) => {
    const ultimo = i === c.totales.length - 1;
    if (ultimo) doc.rect(xTotales, yTotal, anchoTotales, 16).fill(COLOR);
    doc.fillColor(ultimo ? 'white' : 'black').font(ultimo ? 'Helvetica-Bold' : 'Helvetica');
    doc.fontSize(ultimo ? 10 : 8.5);
    doc.text(nombre, xTotales + 6, yTotal + 4, { width: 90 });
    doc.text(`${c.simbolo} ${valor}`, xTotales + 90, yTotal + 4, {
      width: anchoTotales - 96,
      align: 'right',
    });
    yTotal += ultimo ? 16 : 15;
  });

  if (c.textoPie) {
    doc.font('Helvetica').fontSize(8).fillColor(GRIS);
    doc.text(c.textoPie, MARGEN, y + 58, { width: UTIL });
  }
}

/** Marca de agua (si hay) y "Página n de m" en cada hoja. */
function marcasYPaginas(doc: Documento, c: ContenidoPdf): void {
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    if (c.marcaDeAgua) {
      doc.save();
      doc.rotate(-35, { origin: [ANCHO / 2, ALTO / 2] });
      // Del tamaño justo para que entre en una sola línea.
      doc.font('Helvetica-Bold').fillColor('#c0392b').fillOpacity(0.15);
      const tamano = Math.min(
        48,
        (48 * (UTIL - 20)) / doc.fontSize(48).widthOfString(c.marcaDeAgua),
      );
      doc.fontSize(tamano);
      doc.text(c.marcaDeAgua, MARGEN, ALTO / 2 - tamano / 2, {
        width: UTIL,
        align: 'center',
        lineBreak: false,
      });
      doc.restore();
    }
    doc.fillOpacity(1).font('Helvetica').fontSize(7.5).fillColor(GRIS);
    doc.text(
      `Proforma ${c.numero} · Página ${String(i - start + 1)} de ${String(count)}`,
      MARGEN,
      ALTO - MARGEN - 10,
      { width: UTIL, align: 'right', lineBreak: false },
    );
  }
}
