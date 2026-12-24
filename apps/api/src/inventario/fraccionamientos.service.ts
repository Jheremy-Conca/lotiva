import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FRACCIONAMIENTOS_POR_PAGINA,
  NUMERO_FRACCIONAMIENTO_MAXIMO,
  cantidadEnBase,
  compararCantidades,
  costoSalida,
  cuentasFraccionamiento,
  diaEnLima,
  estaVencido,
  formatearCantidad,
  normalizarCantidad,
  numeroFraccionamiento,
  validarCantidadEnUnidad,
  type DatosFraccionamiento,
  type FiltroFraccionamientos,
  type Fraccionamiento,
  type FraccionamientoResumen,
  type RespuestaFraccionamientos,
  type Unidad,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { siguienteNumero } from '../productos/numeracion.js';
import { bloquearExistencia, bloquearProductos, mover } from './stock.js';

/** Decimal de la base a texto, sin ceros de sobra. */
const texto = (valor: Prisma.Decimal) => normalizarCantidad(valor.toFixed());
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);
/** "2027-06-30" → "30/06/2027". */
const diaPeru = (valor: string) => valor.split('-').reverse().join('/');

const CAMPOS = {
  id: true,
  correlativo: true,
  almacen: { select: { id: true, nombre: true } },
  fecha: true,
  productoId: true,
  codigo: true,
  descripcion: true,
  unidad: true,
  lote: { select: { codigo: true, vencimiento: true } },
  presentacion: true,
  envases: true,
  contenido: true,
  merma: true,
  stockAntes: true,
  stockDespues: true,
  costoMerma: true,
  nota: true,
  creadoPor: { select: { id: true, nombre: true } },
  creadoEn: true,
} as const satisfies Prisma.FraccionamientoSelect;

type Fila = Prisma.FraccionamientoGetPayload<{ select: typeof CAMPOS }>;

/** El fraccionamiento para la pantalla. Sin permiso de costos, el costo va en null. */
function aFraccionamiento(fila: Fila, verCostos: boolean): Fraccionamiento {
  const contenido = texto(fila.contenido);
  return {
    id: fila.id,
    numero: numeroFraccionamiento(fila.correlativo),
    almacen: fila.almacen,
    fecha: dia(fila.fecha),
    producto: {
      id: fila.productoId,
      codigo: fila.codigo,
      descripcion: fila.descripcion,
      unidad: fila.unidad as Unidad,
    },
    lote: fila.lote.codigo,
    vencimiento: fila.lote.vencimiento ? dia(fila.lote.vencimiento) : null,
    presentacion: fila.presentacion,
    envases: fila.envases,
    contenido,
    enEnvases: cuentasFraccionamiento({
      stock: '0',
      contenido,
      envases: fila.envases,
      merma: '0',
    }).enEnvases,
    merma: texto(fila.merma),
    stockAntes: texto(fila.stockAntes),
    stockDespues: texto(fila.stockDespues),
    costoMerma: verCostos ? fila.costoMerma.toFixed(2) : null,
    nota: fila.nota,
    creadoPor: fila.creadoPor,
    creadoEn: fila.creadoEn.toISOString(),
  };
}

/** Cómo queda en la auditoría, en textos. */
function fotoAuditoria(f: Fraccionamiento, costoMerma: string) {
  const u = f.producto.unidad;
  return {
    numero: f.numero,
    almacen: f.almacen.nombre,
    producto: `${f.producto.codigo} ${f.producto.descripcion}`,
    lote: f.lote + (f.vencimiento ? ` (vence ${diaPeru(f.vencimiento)})` : ''),
    envases: `${String(f.envases)} ${f.presentacion} = ${formatearCantidad(f.enEnvases)} ${u}`,
    merma: `${formatearCantidad(f.merma)} ${u}`,
    stock: `${formatearCantidad(f.stockAntes)} ${u} → ${formatearCantidad(f.stockDespues)} ${u}`,
    costoMerma: `S/ ${formatearCantidad(costoMerma)}`,
    nota: f.nota,
  };
}

@Injectable()
export class FraccionamientosService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(
    sesion: SesionValidada,
    filtro: FiltroFraccionamientos,
  ): Promise<RespuestaFraccionamientos> {
    const contexto = contextoEmpresa(sesion);
    const where: Prisma.FraccionamientoWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.busqueda ? { OR: this.busqueda(filtro.busqueda) } : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.fraccionamiento.count({ where }),
        tx.fraccionamiento.findMany({
          where,
          select: CAMPOS,
          orderBy: [{ fecha: 'desc' }, { correlativo: 'desc' }],
          skip: (filtro.pagina - 1) * FRACCIONAMIENTOS_POR_PAGINA,
          take: FRACCIONAMIENTOS_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila): FraccionamientoResumen => {
          const f = aFraccionamiento(fila, false);
          return {
            id: f.id,
            numero: f.numero,
            almacen: f.almacen,
            fecha: f.fecha,
            producto: f.producto,
            lote: f.lote,
            presentacion: f.presentacion,
            envases: f.envases,
            merma: f.merma,
            creadoPor: f.creadoPor,
          };
        }),
        total,
        pagina: filtro.pagina,
        porPagina: FRACCIONAMIENTOS_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Fraccionamiento> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(contexto, async (tx) =>
      aFraccionamiento(await this.buscar(tx, id), verCostos),
    );
  }

  /**
   * Registra un fraccionamiento (ejemplo aprobado 5): envases de una presentación armados
   * con un lote. El stock sigue en el mismo lote y unidad; solo sale la merma, al costo
   * promedio (que no cambia). Envases y merma deben caber en el stock del lote. El mismo
   * `idSolicitud` repetido devuelve el mismo fraccionamiento.
   */
  async crear(sesion: SesionValidada, datos: DatosFraccionamiento): Promise<Fraccionamiento> {
    const contexto = contextoEmpresa(sesion);
    const verCostos = sesion.permisos.includes('inventario.costos');
    return this.bd.enEmpresa(contexto, async (tx) => {
      const repetido = await this.porSolicitud(tx, datos.idSolicitud);
      if (repetido) return aFraccionamiento(repetido, verCostos);
      // Dos envíos iguales a la vez: el segundo espera al primero y devuelve el suyo.
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
      const mientras = await this.porSolicitud(tx, datos.idSolicitud);
      if (mientras) return aFraccionamiento(mientras, verCostos);

      const almacen = await tx.almacen.findUnique({
        where: { id: datos.almacenId },
        select: { id: true, nombre: true, activo: true },
      });
      if (!almacen) throw new NotFoundException('Ese almacén no existe en esta empresa');
      if (!almacen.activo) {
        throw new BadRequestException(
          `El almacén ${almacen.nombre} está desactivado: actívalo para fraccionar`,
        );
      }
      const producto = await tx.producto.findUnique({
        where: { id: datos.productoId },
        select: { id: true, codigo: true, nombre: true, unidadBase: true },
      });
      if (!producto) throw new BadRequestException('Ese producto no existe en esta empresa');
      const unidad = producto.unidadBase as Unidad;
      const presentacion = await tx.presentacion.findUnique({
        where: { id: datos.presentacionId },
        select: { productoId: true, nombre: true, cantidad: true, unidad: true },
      });
      if (presentacion?.productoId !== producto.id) {
        throw new BadRequestException(`Esa presentación no es de ${producto.codigo}`);
      }
      const contenido = cantidadEnBase(
        texto(presentacion.cantidad),
        presentacion.unidad as Unidad,
        unidad,
      );
      if (contenido === null) {
        throw new BadRequestException(
          `La presentación ${presentacion.nombre} no se puede expresar en ${unidad}`,
        );
      }
      const conMerma = compararCantidades(datos.merma, '0') > 0;
      const errorMerma = conMerma ? validarCantidadEnUnidad(datos.merma, unidad) : null;
      if (errorMerma) throw new BadRequestException(errorMerma);

      const lote = await tx.lote.findUnique({
        where: {
          empresaId_productoId_codigo: {
            empresaId: contexto.empresaId,
            productoId: producto.id,
            codigo: datos.lote,
          },
        },
        select: { id: true, vencimiento: true },
      });
      if (!lote) {
        throw new BadRequestException(`${producto.codigo} no tiene el lote ${datos.lote}`);
      }
      const vencimiento = lote.vencimiento ? dia(lote.vencimiento) : null;
      if (vencimiento && estaVencido(vencimiento, diaEnLima(new Date()))) {
        throw new BadRequestException(
          `El lote ${datos.lote} venció el ${diaPeru(vencimiento)}: no se fracciona`,
        );
      }

      // Bloquea el producto y luego el stock del lote, como toda operación de stock.
      const costos = await bloquearProductos(tx, contexto.empresaId, [producto.id]);
      const existencia = await bloquearExistencia(
        tx,
        contexto.empresaId,
        almacen.id,
        producto.id,
        lote.id,
      );
      const cuentas = cuentasFraccionamiento({
        stock: existencia.cantidad,
        contenido,
        envases: datos.envases,
        merma: datos.merma,
      });
      if (!cuentas.alcanza) {
        throw new ConflictException(
          `${String(datos.envases)} envases de ${formatearCantidad(contenido)} ${unidad} y ` +
            `${formatearCantidad(datos.merma)} ${unidad} de merma suman ` +
            `${formatearCantidad(cuentas.usado)} ${unidad}, y el lote ${datos.lote} de ` +
            `${producto.codigo} tiene ${formatearCantidad(existencia.cantidad)} ${unidad} en ${almacen.nombre}`,
        );
      }

      const correlativo = await siguienteNumero(tx, contexto.empresaId, 'fraccionamiento');
      if (correlativo > NUMERO_FRACCIONAMIENTO_MAXIMO) {
        throw new BadRequestException('Se acabaron los números de fraccionamientos');
      }
      const costoUnitario = costos.get(producto.id)?.costoPromedio ?? '0';
      const costoMerma = costoSalida(datos.merma, costoUnitario);
      const { id } = await tx.fraccionamiento.create({
        data: {
          empresaId: contexto.empresaId,
          correlativo,
          almacenId: almacen.id,
          fecha: fecha(diaEnLima(new Date())),
          productoId: producto.id,
          codigo: producto.codigo,
          descripcion: producto.nombre,
          unidad,
          loteId: lote.id,
          presentacion: presentacion.nombre,
          envases: datos.envases,
          contenido,
          merma: datos.merma,
          stockAntes: existencia.cantidad,
          stockDespues: cuentas.queda,
          costoUnitario,
          costoMerma,
          nota: datos.nota,
          idSolicitud: datos.idSolicitud,
          creadoPorId: contexto.usuarioId,
        },
        select: { id: true },
      });
      if (conMerma) {
        await mover(tx, contexto, costos, {
          tipo: 'fraccionamiento_merma',
          efecto: 'salida',
          almacenId: almacen.id,
          productoId: producto.id,
          loteId: lote.id,
          unidad,
          cantidad: `-${datos.merma}`,
          costoUnitario,
          fraccionamientoId: id,
          motivo: `Fraccionamiento ${numeroFraccionamiento(correlativo)}: ${String(datos.envases)} ${presentacion.nombre}`,
        });
      }

      const fraccionamiento = aFraccionamiento(await this.buscar(tx, id), true);
      await this.auditar(tx, contexto, id, fotoAuditoria(fraccionamiento, costoMerma));
      return verCostos ? fraccionamiento : { ...fraccionamiento, costoMerma: null };
    });
  }

  /** Número, código o nombre del producto, o lote. */
  private busqueda(busqueda: string): Prisma.FraccionamientoWhereInput[] {
    const limpia = busqueda.trim();
    const condiciones: Prisma.FraccionamientoWhereInput[] = [
      { codigo: { equals: limpia, mode: 'insensitive' } },
      { descripcion: { contains: limpia, mode: 'insensitive' } },
      { lote: { codigo: limpia.toUpperCase() } },
    ];
    const numero = /^(?:FR-?)?0*(\d{1,8})$/i.exec(limpia);
    if (numero?.[1]) condiciones.push({ correlativo: Number(numero[1]) });
    return condiciones;
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'fraccionamiento',
        entidadId: id,
        accion: 'registrar_fraccionamiento',
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.fraccionamiento.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Fila> {
    const fila = await tx.fraccionamiento.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese fraccionamiento no existe en esta empresa');
    return fila;
  }
}
