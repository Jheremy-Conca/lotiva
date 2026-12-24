import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ESTADOS_ANULABLES,
  ESTADOS_CON_PRECIO_DE_REFERENCIA,
  ESTADOS_EDITABLES,
  ETIQUETAS_ESTADOS_PROFORMA,
  NUMERO_PROFORMA_MAXIMO,
  PROFORMAS_POR_PAGINA,
  calcularProforma,
  diaEnLima,
  estadoDescuento,
  formatearCantidad,
  formatearMonto,
  normalizarCantidad,
  numeroPedido,
  numeroProforma,
  sumarDias,
  tieneDescuento,
  validarCantidadEnUnidad,
  type DatosProforma,
  type EstadoProforma,
  type FiltroProformas,
  type Moneda,
  type PrecioSugerido,
  type Proforma,
  type ProformaResumen,
  type RespuestaProformas,
  type Unidad,
} from '@lotiva/shared';
import type { consultaPrecioSugeridoSchema } from '@lotiva/shared';
import type { z } from 'zod';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import type { Prisma } from '../generated/prisma/client.js';
import { siguienteNumero } from '../productos/numeracion.js';
import { AlmacenArchivos } from '../archivos/almacen-archivos.js';
import { leerOpcionesVentas } from '../empresa/opciones-ventas.js';
import { ConfiguracionProformasService, tipoNumeracion } from './configuracion.service.js';
import { armarContenido } from './pdf/contenido.js';
import { dibujarPdf } from './pdf/dibujar.js';

/** Formatos de imagen que el PDF puede incluir. */
const LOGOS_PARA_PDF = new Set(['image/png', 'image/jpeg']);

type ConsultaPrecioSugerido = z.infer<typeof consultaPrecioSugeridoSchema>;

/** Decimal de la base a texto, sin notación científica ni ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
/** Importe con sus 2 decimales: "1120.00". */
const importe = (valor: Prisma.Decimal) => valor.toFixed(2);
/** Fecha (columna DATE) a AAAA-MM-DD. */
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
/** AAAA-MM-DD a fecha para una columna DATE. */
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);

const CAMPOS_PROFORMA = {
  id: true,
  serie: true,
  correlativo: true,
  estado: true,
  clienteId: true,
  clienteTipoDocumento: true,
  clienteNumeroDocumento: true,
  clienteNombre: true,
  clienteDireccion: true,
  vendedorId: true,
  vendedor: { select: { usuario: { select: { id: true, nombre: true } } } },
  moneda: true,
  tipoCambio: true,
  fechaEmision: true,
  diasVigencia: true,
  fechaVencimiento: true,
  condicionPago: true,
  tasaIgv: true,
  gravado: true,
  igv: true,
  total: true,
  descuentos: true,
  descuentoMaximo: true,
  descuentoAprobadoPor: { select: { id: true, nombre: true } },
  descuentoAprobadoEn: true,
  emitidaPor: { select: { id: true, nombre: true } },
  emitidaEn: true,
  anuladaPor: { select: { id: true, nombre: true } },
  anuladaEn: true,
  motivoAnulacion: true,
  actualizadoEn: true,
  lineas: {
    select: {
      productoId: true,
      codigo: true,
      descripcion: true,
      unidad: true,
      cantidad: true,
      precio: true,
      descuento: true,
      descuentoMonto: true,
      motivoDescuento: true,
      descuentoPor: { select: { id: true, nombre: true } },
      descuentoEn: true,
      importe: true,
    },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.ProformaSelect;

type FilaProforma = Prisma.ProformaGetPayload<{ select: typeof CAMPOS_PROFORMA }>;

/** `tope`: tope de descuento de la empresa hoy, para decir si hace falta aprobación. */
function aProforma(fila: FilaProforma, tope: string): Proforma {
  const maximo = texto(fila.descuentoMaximo);
  const aprobacion =
    fila.descuentoAprobadoPor && fila.descuentoAprobadoEn
      ? { por: fila.descuentoAprobadoPor, en: fila.descuentoAprobadoEn.toISOString() }
      : null;
  return {
    id: fila.id,
    numero: numeroProforma(fila.serie, fila.correlativo),
    estado: fila.estado as EstadoProforma,
    cliente: {
      id: fila.clienteId,
      tipoDocumento: fila.clienteTipoDocumento,
      numeroDocumento: fila.clienteNumeroDocumento,
      nombre: fila.clienteNombre,
      direccion: fila.clienteDireccion,
    },
    vendedor: fila.vendedor.usuario,
    moneda: fila.moneda as Moneda,
    tipoCambio: fila.tipoCambio ? texto(fila.tipoCambio) : null,
    fechaEmision: dia(fila.fechaEmision),
    diasVigencia: fila.diasVigencia,
    fechaVencimiento: dia(fila.fechaVencimiento),
    condicionPago: fila.condicionPago,
    tasaIgv: texto(fila.tasaIgv),
    lineas: fila.lineas.map((linea) => ({
      productoId: linea.productoId,
      codigo: linea.codigo,
      descripcion: linea.descripcion,
      unidad: linea.unidad as Unidad,
      cantidad: texto(linea.cantidad),
      precio: texto(linea.precio),
      descuento: texto(linea.descuento),
      descuentoMonto: importe(linea.descuentoMonto),
      motivoDescuento: linea.motivoDescuento,
      descuentoPor: linea.descuentoPor,
      descuentoEn: linea.descuentoEn?.toISOString() ?? null,
      importe: importe(linea.importe),
    })),
    descuentos: importe(fila.descuentos),
    gravado: importe(fila.gravado),
    igv: importe(fila.igv),
    total: importe(fila.total),
    descuento: {
      maximo,
      tope,
      estado: estadoDescuento(maximo, tope, aprobacion !== null),
      aprobacion,
    },
    emision:
      fila.emitidaPor && fila.emitidaEn
        ? { por: fila.emitidaPor, en: fila.emitidaEn.toISOString() }
        : null,
    anulacion:
      fila.anuladaPor && fila.anuladaEn && fila.motivoAnulacion
        ? {
            por: fila.anuladaPor,
            en: fila.anuladaEn.toISOString(),
            motivo: fila.motivoAnulacion,
          }
        : null,
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}

/** Al editar una emitida, vuelve a borrador y hay que emitirla de nuevo. */
const SIN_EMISION = { estado: 'borrador', emitidaPorId: null, emitidaEn: null } as const;

/** Cómo queda la proforma en la auditoría, en textos. */
function fotoAuditoria(proforma: Proforma) {
  return {
    numero: proforma.numero,
    estado: ETIQUETAS_ESTADOS_PROFORMA[proforma.estado],
    cliente: `${proforma.cliente.numeroDocumento} ${proforma.cliente.nombre}`,
    moneda: proforma.moneda,
    tipoCambio: proforma.tipoCambio,
    diasVigencia: String(proforma.diasVigencia),
    condicionPago: proforma.condicionPago,
    lineas: proforma.lineas
      .map(
        (l) =>
          `${l.codigo} ${l.descripcion}: ${formatearCantidad(l.cantidad)} ${l.unidad} × ${l.precio}` +
          (tieneDescuento(l.descuento) ? ` − ${l.descuento} % (${l.motivoDescuento ?? ''})` : ''),
      )
      .join('; '),
    // Solo si hay descuentos, para no llenar la auditoría de "S/ 0.00".
    descuentos: tieneDescuento(proforma.descuentos)
      ? formatearMonto(proforma.descuentos, proforma.moneda)
      : null,
    total: formatearMonto(proforma.total, proforma.moneda),
  };
}

/** Lo que define el monto de cada línea: si cambia, una aprobación de descuento ya no vale. */
const huellaLineas = (
  moneda: string,
  lineas: readonly { productoId: string; cantidad: string; precio: string; descuento: string }[],
) =>
  JSON.stringify([
    moneda,
    lineas.map((l) => [
      l.productoId,
      normalizarCantidad(l.cantidad),
      normalizarCantidad(l.precio),
      normalizarCantidad(l.descuento),
    ]),
  ]);

/** Al cambiar las líneas se pierde la aprobación del descuento. */
const SIN_APROBACION_DESCUENTO = {
  descuentoAprobadoPorId: null,
  descuentoAprobadoEn: null,
} as const;

/** Datos ya revisados y calculados, listos para guardar. */
interface Armado {
  cliente: {
    id: string;
    tipoDocumento: string;
    numeroDocumento: string;
    nombre: string;
    direccion: string | null;
  };
  lineas: {
    productoId: string;
    codigo: string;
    descripcion: string;
    unidad: string;
    cantidad: string;
    precio: string;
    descuento: string;
    descuentoMonto: string;
    motivoDescuento: string | null;
    descuentoPorId: string | null;
    descuentoEn: Date | null;
    importe: string;
  }[];
  descuentos: string;
  descuentoMaximo: string;
  gravado: string;
  igv: string;
  total: string;
}

@Injectable()
export class ProformasService {
  constructor(
    @Inject(BaseDatosService) private readonly bd: BaseDatosService,
    @Inject(ConfiguracionProformasService)
    private readonly configuracion: ConfiguracionProformasService,
    @Inject(AlmacenArchivos) private readonly almacen: AlmacenArchivos,
  ) {}

  /** Proformas de la empresa, de la más reciente a la más antigua. */
  async listar(sesion: SesionValidada, filtro: FiltroProformas): Promise<RespuestaProformas> {
    const contexto = contextoEmpresa(sesion);
    const where: Prisma.ProformaWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado ? { estado: filtro.estado } : {}),
      ...(filtro.vendedorId ? { vendedorId: filtro.vendedorId } : {}),
      ...(filtro.desde || filtro.hasta
        ? {
            fechaEmision: {
              ...(filtro.desde ? { gte: fecha(filtro.desde) } : {}),
              ...(filtro.hasta ? { lte: fecha(filtro.hasta) } : {}),
            },
          }
        : {}),
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas, vendedores] = await Promise.all([
        tx.proforma.count({ where }),
        tx.proforma.findMany({
          where,
          select: {
            id: true,
            serie: true,
            correlativo: true,
            estado: true,
            clienteId: true,
            clienteNombre: true,
            vendedor: { select: { usuario: { select: { id: true, nombre: true } } } },
            moneda: true,
            fechaEmision: true,
            fechaVencimiento: true,
            total: true,
          },
          orderBy: [{ fechaEmision: 'desc' }, { creadoEn: 'desc' }],
          skip: (filtro.pagina - 1) * PROFORMAS_POR_PAGINA,
          take: PROFORMAS_POR_PAGINA,
        }),
        tx.proforma.findMany({
          where: { empresaId: contexto.empresaId },
          distinct: ['vendedorId'],
          select: { vendedor: { select: { usuario: { select: { id: true, nombre: true } } } } },
        }),
      ]);
      return {
        elementos: filas.map((fila): ProformaResumen => ({
          id: fila.id,
          numero: numeroProforma(fila.serie, fila.correlativo),
          estado: fila.estado as EstadoProforma,
          cliente: { id: fila.clienteId, nombre: fila.clienteNombre },
          vendedor: fila.vendedor.usuario,
          moneda: fila.moneda as Moneda,
          fechaEmision: dia(fila.fechaEmision),
          fechaVencimiento: dia(fila.fechaVencimiento),
          total: importe(fila.total),
        })),
        total,
        pagina: filtro.pagina,
        porPagina: PROFORMAS_POR_PAGINA,
        vendedores: vendedores
          .map((v) => v.vendedor.usuario)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => await this.cargar(tx, contexto.empresaId, id));
  }

  /**
   * PDF de la proforma, armado al momento (no se guarda). Lo ve quien puede ver
   * proformas; si todavía no está emitida o está anulada, lleva marca de agua.
   */
  async pdf(sesion: SesionValidada, id: string): Promise<{ nombre: string; datos: Buffer }> {
    const contexto = contextoEmpresa(sesion);
    const { proforma, empresa, configuracion } = await this.bd.enEmpresa(contexto, async (tx) => {
      const proforma = await this.cargar(tx, contexto.empresaId, id);
      const empresa = await tx.empresa.findUniqueOrThrow({
        where: { id: contexto.empresaId },
        select: {
          razonSocial: true,
          nombreComercial: true,
          ruc: true,
          direccion: true,
          logoRuta: true,
        },
      });
      const configuracion = await this.configuracion.leer(tx, contexto.empresaId);
      return { proforma, empresa, configuracion };
    });
    const logo = empresa.logoRuta ? await this.leerLogo(empresa.logoRuta) : null;
    const contenido = armarContenido(
      proforma,
      {
        razonSocial: empresa.razonSocial,
        nombreComercial: empresa.nombreComercial,
        ruc: empresa.ruc,
        direccion: empresa.direccion,
        textoEncabezado: configuracion.textoEncabezado,
      },
      configuracion.textoPie,
    );
    return { nombre: `${proforma.numero}.pdf`, datos: await dibujarPdf(contenido, logo) };
  }

  /** Si el logo no se puede leer o es de otro formato, el PDF sale sin logo. */
  private async leerLogo(ruta: string): Promise<Uint8Array | null> {
    try {
      const archivo = await this.almacen.descargar(ruta);
      return archivo && LOGOS_PARA_PDF.has(archivo.tipo) ? archivo.datos : null;
    } catch {
      return null;
    }
  }

  /** Crea un borrador con el siguiente número de la serie configurada. */
  async crear(sesion: SesionValidada, datos: DatosProforma): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const configuracion = await this.configuracion.leer(tx, contexto.empresaId);
      const armado = await this.armar(tx, contexto, datos, configuracion.tasaIgv, []);
      const correlativo = await siguienteNumero(
        tx,
        contexto.empresaId,
        tipoNumeracion(configuracion.serie),
      );
      if (correlativo > NUMERO_PROFORMA_MAXIMO) {
        throw new BadRequestException(
          `Se acabaron los números de la serie ${configuracion.serie}: cámbiala en Empresa → Proformas`,
        );
      }
      const emision = diaEnLima(new Date());
      const { id } = await tx.proforma.create({
        data: {
          empresaId: contexto.empresaId,
          serie: configuracion.serie,
          correlativo,
          vendedorId: contexto.usuarioId,
          fechaEmision: fecha(emision),
          tasaIgv: configuracion.tasaIgv,
          ...this.columnas(datos, armado, emision),
        },
        select: { id: true },
      });
      await this.guardarLineas(tx, contexto, id, armado);
      const proforma = await this.cargar(tx, contexto.empresaId, id);
      await this.auditar(tx, contexto, id, 'crear_proforma', null, fotoAuditoria(proforma));
      return proforma;
    });
  }

  /**
   * Edita una proforma. El vendedor solo edita las suyas; quien tiene
   * "proformas.editar", también las de otros. Un borrador sigue en borrador; una
   * emitida vuelve a borrador.
   */
  async editar(sesion: SesionValidada, id: string, datos: DatosProforma): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.cargar(tx, contexto.empresaId, id, true);
      this.exigirDuenoOPermiso(sesion, actual, 'editar');
      if (!ESTADOS_EDITABLES.includes(actual.estado)) {
        throw new ConflictException('Esta proforma ya no se puede editar');
      }
      const armado = await this.armar(tx, contexto, datos, actual.tasaIgv, actual.lineas);
      // Cambiar productos, cantidades, precios o descuentos pide aprobar el descuento otra vez.
      const cambioMontos =
        huellaLineas(actual.moneda, actual.lineas) !== huellaLineas(datos.moneda, datos.lineas);
      await tx.proforma.update({
        where: { id },
        data: {
          ...this.columnas(datos, armado, actual.fechaEmision),
          ...(actual.estado === 'borrador' ? {} : SIN_EMISION),
          ...(cambioMontos ? SIN_APROBACION_DESCUENTO : {}),
        },
        select: { id: true },
      });
      await tx.proformaLinea.deleteMany({
        where: { empresaId: contexto.empresaId, proformaId: id },
      });
      await this.guardarLineas(tx, contexto, id, armado);
      const proforma = await this.cargar(tx, contexto.empresaId, id);
      const [anterior, nuevo] = diferencias(fotoAuditoria(actual), fotoAuditoria(proforma));
      if (Object.keys(nuevo).length > 0) {
        await this.auditar(tx, contexto, id, 'editar_proforma', anterior, nuevo);
      }
      return proforma;
    });
  }

  /**
   * Borrador → Emitida, sin aprobación previa. Lo hace el dueño o quien edita proformas
   * de otros, y solo sobre la versión que vio.
   */
  async emitir(sesion: SesionValidada, id: string, version: string): Promise<Proforma> {
    return this.cambiarEstado(sesion, id, (actual, contexto) => {
      this.exigirDuenoOPermiso(sesion, actual, 'emitir');
      if (actual.estado !== 'borrador') {
        throw new ConflictException(
          `Solo se emite un borrador: esta proforma está ${ETIQUETAS_ESTADOS_PROFORMA[actual.estado].toLowerCase()}`,
        );
      }
      if (new Date(version).getTime() !== new Date(actual.actualizadoEn).getTime()) {
        throw new ConflictException(
          'La proforma cambió mientras la veías: vuelve a abrirla antes de emitirla',
        );
      }
      if (actual.descuento.estado === 'por_aprobar') {
        throw new ConflictException(
          `Un descuento de ${actual.descuento.maximo} % supera el tope de ${actual.descuento.tope} %: ` +
            'el Encargado o el Administrador debe aprobarlo antes de emitir',
        );
      }
      return { estado: 'emitida', emitidaPorId: contexto.usuarioId, emitidaEn: new Date() };
    });
  }

  /** Anula con motivo. No se deshace. */
  async anular(sesion: SesionValidada, id: string, motivo: string): Promise<Proforma> {
    return this.cambiarEstado(
      sesion,
      id,
      (actual, contexto) => {
        if (!ESTADOS_ANULABLES.includes(actual.estado)) {
          throw new ConflictException('Esta proforma ya está anulada');
        }
        return {
          estado: 'anulada',
          anuladaPorId: contexto.usuarioId,
          anuladaEn: new Date(),
          motivoAnulacion: motivo,
        };
      },
      async (tx, actual) => {
        // Con un pedido vigente, primero se anula el pedido (libera su reserva).
        const pedido = await tx.pedido.findFirst({
          where: { proformaId: actual.id, estado: { not: 'anulado' } },
          select: { correlativo: true },
        });
        if (pedido) {
          throw new ConflictException(
            `Esta proforma tiene el pedido ${numeroPedido(pedido.correlativo)}: anúlalo primero`,
          );
        }
      },
    );
  }

  /**
   * Aprueba un descuento sobre el tope (permiso "proformas.aprobar_descuentos"). Solo en
   * borrador, sobre la versión que se vio, y nunca en una proforma propia (la base también
   * lo impide). Si después cambian las líneas, la aprobación se pierde.
   */
  async aprobarDescuento(sesion: SesionValidada, id: string, version: string): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.cargar(tx, contexto.empresaId, id, true);
      if (actual.vendedor.id === contexto.usuarioId) {
        throw new ForbiddenException(
          'No puedes aprobar el descuento de tu propia proforma: pídelo al Encargado o al Administrador',
        );
      }
      if (actual.estado !== 'borrador') {
        throw new ConflictException('Solo se aprueba el descuento de un borrador');
      }
      if (actual.descuento.estado === 'aprobado') {
        throw new ConflictException('Este descuento ya está aprobado');
      }
      if (actual.descuento.estado !== 'por_aprobar') {
        throw new ConflictException(
          `Ningún descuento supera el tope de ${actual.descuento.tope} %: no hace falta aprobarlo`,
        );
      }
      if (new Date(version).getTime() !== new Date(actual.actualizadoEn).getTime()) {
        throw new ConflictException(
          'La proforma cambió mientras la veías: vuelve a abrirla antes de aprobar el descuento',
        );
      }
      await tx.proforma.update({
        where: { id },
        data: { descuentoAprobadoPorId: contexto.usuarioId, descuentoAprobadoEn: new Date() },
        select: { id: true },
      });
      const proforma = await this.cargar(tx, contexto.empresaId, id);
      await this.auditar(
        tx,
        contexto,
        id,
        'aprobar_descuento_proforma',
        { descuento: 'Por aprobar' },
        {
          descuento: 'Aprobado',
          tope: `${actual.descuento.tope} %`,
          lineas: actual.lineas
            .filter((l) => tieneDescuento(l.descuento))
            .map((l) => `${l.codigo}: ${l.descuento} % (${l.motivoDescuento ?? ''})`)
            .join('; '),
          descuentos: formatearMonto(actual.descuentos, actual.moneda),
        },
      );
      return proforma;
    });
  }

  /**
   * Copia una proforma en un borrador nuevo del mismo cliente, a nombre de quien la duplica.
   * Cada línea toma el precio de la última proforma emitida a ese cliente en esa moneda; si
   * no hay, se queda con el de la original. La original no cambia.
   */
  async duplicar(sesion: SesionValidada, id: string): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    const datos = await this.bd.enEmpresa(contexto, async (tx): Promise<DatosProforma> => {
      const original = await this.cargar(tx, contexto.empresaId, id);
      const ultimos = await this.ultimosPrecios(
        tx,
        contexto.empresaId,
        original.cliente.id,
        original.moneda,
        original.lineas.map((l) => l.productoId),
      );
      return {
        clienteId: original.cliente.id,
        moneda: original.moneda,
        tipoCambio: original.tipoCambio,
        diasVigencia: original.diasVigencia,
        condicionPago: original.condicionPago,
        lineas: original.lineas.map((l) => ({
          productoId: l.productoId,
          cantidad: l.cantidad,
          precio: ultimos.get(l.productoId) ?? l.precio,
          // El descuento se copia con su motivo; si supera el tope, se aprueba de nuevo.
          descuento: l.descuento,
          motivoDescuento: l.motivoDescuento,
        })),
      };
    });
    return this.crear(sesion, datos);
  }

  /** Precio de la última proforma emitida a ese cliente en esa moneda, por producto. */
  private async ultimosPrecios(
    tx: Transaccion,
    empresaId: string,
    clienteId: string,
    moneda: Moneda,
    productoIds: readonly string[],
  ): Promise<Map<string, string>> {
    const filas = await tx.proformaLinea.findMany({
      where: {
        empresaId,
        productoId: { in: [...new Set(productoIds)] },
        proforma: { clienteId, moneda, estado: { in: [...ESTADOS_CON_PRECIO_DE_REFERENCIA] } },
      },
      orderBy: [
        { proforma: { fechaEmision: 'desc' } },
        { proforma: { correlativo: 'desc' } },
        { orden: 'desc' },
      ],
      select: { productoId: true, precio: true },
    });
    const precios = new Map<string, string>();
    for (const fila of filas) {
      if (!precios.has(fila.productoId)) precios.set(fila.productoId, texto(fila.precio));
    }
    return precios;
  }

  /**
   * Precio que se propone al agregar un producto: el de la última proforma emitida a ese
   * cliente en la misma moneda; si no hay, el precio de lista en esa moneda.
   */
  async precioSugerido(
    sesion: SesionValidada,
    consulta: ConsultaPrecioSugerido,
  ): Promise<PrecioSugerido> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const ultima = await tx.proformaLinea.findFirst({
        where: {
          empresaId: contexto.empresaId,
          productoId: consulta.productoId,
          proforma: {
            clienteId: consulta.clienteId,
            moneda: consulta.moneda,
            estado: { in: [...ESTADOS_CON_PRECIO_DE_REFERENCIA] },
          },
        },
        orderBy: [
          { proforma: { fechaEmision: 'desc' } },
          { proforma: { correlativo: 'desc' } },
          { orden: 'desc' },
        ],
        select: {
          precio: true,
          proforma: { select: { serie: true, correlativo: true, fechaEmision: true } },
        },
      });
      if (ultima) {
        return {
          origen: 'ultima_proforma',
          precio: texto(ultima.precio),
          numero: numeroProforma(ultima.proforma.serie, ultima.proforma.correlativo),
          fechaEmision: dia(ultima.proforma.fechaEmision),
        };
      }
      const producto = await tx.producto.findUnique({
        where: { id: consulta.productoId },
        select: { precioLista: true, monedaPrecioLista: true },
      });
      if (!producto) throw new NotFoundException('Ese producto no existe en esta empresa');
      if (producto.precioLista && producto.monedaPrecioLista === consulta.moneda) {
        return { origen: 'lista', precio: texto(producto.precioLista) };
      }
      return { origen: 'ninguno' };
    });
  }

  /** Número ("PF01-00000027" o "27"), nombre o documento del cliente. */
  private busqueda(busqueda: string): Prisma.ProformaWhereInput[] {
    const condiciones: Prisma.ProformaWhereInput[] = [
      { clienteNombre: { contains: busqueda, mode: 'insensitive' } },
      { clienteNumeroDocumento: { contains: busqueda } },
    ];
    const numero = /^(?:([A-Za-z0-9]{4})-)?0*(\d{1,8})$/.exec(busqueda.trim());
    if (numero?.[2]) {
      condiciones.push({
        correlativo: Number(numero[2]),
        ...(numero[1] ? { serie: numero[1].toUpperCase() } : {}),
      });
    }
    return condiciones;
  }

  /** Revisa cliente y productos de la empresa, copia sus datos y calcula importes y totales. */
  private async armar(
    tx: Transaccion,
    contexto: ContextoSesion,
    datos: DatosProforma,
    tasaIgv: string,
    anteriores: Proforma['lineas'],
  ): Promise<Armado> {
    const cliente = await tx.cliente.findUnique({
      where: { id: datos.clienteId },
      select: {
        id: true,
        tipoDocumento: true,
        numeroDocumento: true,
        nombre: true,
        direccion: true,
        activo: true,
      },
    });
    if (!cliente) throw new BadRequestException('El cliente elegido no existe en esta empresa');
    if (!cliente.activo)
      throw new BadRequestException(`El cliente ${cliente.nombre} está desactivado`);

    const ids = [...new Set(datos.lineas.map((l) => l.productoId))];
    const productos = new Map(
      (
        await tx.producto.findMany({
          where: { id: { in: ids } },
          select: { id: true, codigo: true, nombre: true, unidadBase: true, activo: true },
        })
      ).map((p) => [p.id, p]),
    );
    const calculo = calcularProforma(datos.lineas, tasaIgv);
    // Un descuento que ya estaba (mismo producto, porcentaje y motivo) conserva quién y cuándo.
    const previos = anteriores.filter((l) => l.descuentoPor && l.descuentoEn);
    const ahora = new Date();
    const lineas = datos.lineas.map((linea, i) => {
      const producto = productos.get(linea.productoId);
      const fila = `Línea ${String(i + 1)}`;
      if (!producto)
        throw new BadRequestException(`${fila}: el producto no existe en esta empresa`);
      if (!producto.activo) {
        throw new BadRequestException(
          `${fila}: ${producto.codigo} ${producto.nombre} está desactivado`,
        );
      }
      const error = validarCantidadEnUnidad(linea.cantidad, producto.unidadBase as Unidad);
      if (error) throw new BadRequestException(`${fila}: ${error}`);
      const montos = calculo.lineas[i];
      if (!montos) throw new Error('Falta el cálculo de una línea');
      let autor: { descuentoPorId: string | null; descuentoEn: Date | null } = {
        descuentoPorId: null,
        descuentoEn: null,
      };
      if (tieneDescuento(linea.descuento)) {
        const indice = previos.findIndex(
          (p) =>
            p.productoId === linea.productoId &&
            p.descuento === normalizarCantidad(linea.descuento) &&
            p.motivoDescuento === linea.motivoDescuento,
        );
        const previo = indice >= 0 ? previos.splice(indice, 1)[0] : undefined;
        autor =
          previo?.descuentoPor && previo.descuentoEn
            ? { descuentoPorId: previo.descuentoPor.id, descuentoEn: new Date(previo.descuentoEn) }
            : { descuentoPorId: contexto.usuarioId, descuentoEn: ahora };
      }
      return {
        productoId: producto.id,
        codigo: producto.codigo,
        descripcion: producto.nombre,
        unidad: producto.unidadBase,
        cantidad: linea.cantidad,
        precio: linea.precio,
        descuento: linea.descuento,
        descuentoMonto: montos.descuento,
        motivoDescuento: linea.motivoDescuento,
        ...autor,
        importe: montos.importe,
      };
    });
    const suma = {
      gravado: calculo.gravado,
      igv: calculo.igv,
      total: calculo.total,
      descuentos: calculo.descuentos,
      descuentoMaximo: calculo.maximo,
    };
    return {
      cliente: {
        id: cliente.id,
        tipoDocumento: cliente.tipoDocumento,
        numeroDocumento: cliente.numeroDocumento,
        nombre: cliente.nombre,
        direccion: cliente.direccion,
      },
      lineas,
      ...suma,
    };
  }

  /** Columnas que se guardan al crear y al editar. */
  private columnas(datos: DatosProforma, armado: Armado, emision: string) {
    return {
      clienteId: armado.cliente.id,
      clienteTipoDocumento: armado.cliente.tipoDocumento,
      clienteNumeroDocumento: armado.cliente.numeroDocumento,
      clienteNombre: armado.cliente.nombre,
      clienteDireccion: armado.cliente.direccion,
      moneda: datos.moneda,
      tipoCambio: datos.tipoCambio,
      diasVigencia: datos.diasVigencia,
      fechaVencimiento: fecha(sumarDias(emision, datos.diasVigencia)),
      condicionPago: datos.condicionPago,
      gravado: armado.gravado,
      igv: armado.igv,
      total: armado.total,
      descuentos: armado.descuentos,
      descuentoMaximo: armado.descuentoMaximo,
    };
  }

  private async guardarLineas(
    tx: Transaccion,
    contexto: ContextoSesion,
    proformaId: string,
    armado: Armado,
  ): Promise<void> {
    await tx.proformaLinea.createMany({
      data: armado.lineas.map((linea, orden) => ({
        empresaId: contexto.empresaId,
        proformaId,
        orden,
        ...linea,
      })),
    });
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion:
      | 'crear_proforma'
      | 'editar_proforma'
      | 'cambiar_estado_proforma'
      | 'aprobar_descuento_proforma',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'proforma',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  /**
   * Cambia el estado con la fila bloqueada: dos personas a la vez no pueden emitir
   * o anular la misma proforma. Deja el cambio en la auditoría.
   */
  private async cambiarEstado(
    sesion: SesionValidada,
    id: string,
    cambio: (
      actual: Proforma,
      contexto: ContextoSesion,
    ) => Omit<Prisma.ProformaUncheckedUpdateInput, 'estado'> & { estado: EstadoProforma },
    verificar?: (tx: Transaccion, actual: Proforma) => Promise<void>,
  ): Promise<Proforma> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.cargar(tx, contexto.empresaId, id, true);
      const datos = cambio(actual, contexto);
      if (verificar) await verificar(tx, actual);
      await tx.proforma.update({ where: { id }, data: datos, select: { id: true } });
      const proforma = await this.cargar(tx, contexto.empresaId, id);
      await this.auditar(
        tx,
        contexto,
        id,
        'cambiar_estado_proforma',
        { estado: ETIQUETAS_ESTADOS_PROFORMA[actual.estado] },
        {
          estado: ETIQUETAS_ESTADOS_PROFORMA[datos.estado],
          ...(proforma.anulacion ? { motivo: proforma.anulacion.motivo } : {}),
        },
      );
      return proforma;
    });
  }

  /** El vendedor solo trabaja sus proformas; quien tiene "proformas.editar", también las de otros. */
  private exigirDuenoOPermiso(
    sesion: SesionValidada,
    proforma: Proforma,
    accion: 'editar' | 'emitir',
  ): void {
    if (
      proforma.vendedor.id !== sesion.usuario.id &&
      !sesion.permisos.includes('proformas.editar')
    ) {
      throw new ForbiddenException(`Solo puedes ${accion} tus propias proformas`);
    }
  }

  /** La proforma con el estado de su descuento frente al tope actual de la empresa. */
  private async cargar(
    tx: Transaccion,
    empresaId: string,
    id: string,
    bloquear = false,
  ): Promise<Proforma> {
    const fila = await this.buscar(tx, id, bloquear);
    const { topeDescuento } = await leerOpcionesVentas(tx, empresaId);
    return aProforma(fila, topeDescuento);
  }

  /** Busca la proforma en la empresa actual. Con `bloquear`, la reserva hasta terminar. */
  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<FilaProforma> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.proformas WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.proforma.findUnique({ where: { id }, select: CAMPOS_PROFORMA });
    if (!fila) throw new NotFoundException('Esa proforma no existe en esta empresa');
    return fila;
  }
}
