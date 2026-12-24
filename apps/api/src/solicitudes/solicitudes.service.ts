import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ACCION_INICIAL,
  ACCION_TRAS_ENVIAR,
  DIAS_TRAS_ENVIAR,
  ESTADOS_CON_PRECIO_DE_REFERENCIA,
  ESTADOS_SOLICITUD_ABIERTOS,
  ETIQUETAS_ESTADOS_SOLICITUD,
  SOLICITUDES_POR_PAGINA,
  VISTAS_BANDEJA,
  diaEnLima,
  numeroProforma,
  sumarDias,
  urgencia,
  type DatosSolicitud,
  type EstadoSolicitud,
  type FiltroSolicitudes,
  type ProformaSolicitud,
  type RespuestaSolicitudes,
  type SeguimientoSolicitud,
  type Solicitud,
  type VistaBandeja,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import type { Prisma } from '../generated/prisma/client.js';

/** Fecha (columna DATE) a AAAA-MM-DD, y al revés. */
const dia = (valor: Date) => valor.toISOString().slice(0, 10);
const fecha = (valor: string) => new Date(`${valor}T00:00:00Z`);

const persona = { select: { id: true, nombre: true } } as const;

const CAMPOS = {
  id: true,
  estado: true,
  mensaje: true,
  proximaAccion: true,
  proximaFecha: true,
  cerradaEn: true,
  motivoCierre: true,
  creadaEn: true,
  actualizadoEn: true,
  cliente: {
    select: {
      id: true,
      nombre: true,
      numeroDocumento: true,
      contactos: {
        where: { telefono: { not: null } },
        select: { telefono: true },
        orderBy: { orden: 'asc' },
        take: 1,
      },
    },
  },
  vendedor: { select: { usuario: persona } },
  proforma: {
    select: { id: true, serie: true, correlativo: true, estado: true, total: true, moneda: true },
  },
  cerradaPor: persona,
  creadaPor: persona,
} as const satisfies Prisma.SolicitudSelect;

type Fila = Prisma.SolicitudGetPayload<{ select: typeof CAMPOS }>;

function aSolicitud(fila: Fila, hoy: string): Solicitud {
  const abierta = ESTADOS_SOLICITUD_ABIERTOS.includes(fila.estado as EstadoSolicitud);
  const proximaFecha = fila.proximaFecha ? dia(fila.proximaFecha) : null;
  return {
    id: fila.id,
    estado: fila.estado as EstadoSolicitud,
    cliente: {
      id: fila.cliente.id,
      nombre: fila.cliente.nombre,
      numeroDocumento: fila.cliente.numeroDocumento,
      telefono: fila.cliente.contactos[0]?.telefono ?? null,
    },
    vendedor: fila.vendedor.usuario,
    mensaje: fila.mensaje,
    proximaAccion: fila.proximaAccion,
    proximaFecha,
    urgencia: abierta && proximaFecha ? urgencia(proximaFecha, hoy) : null,
    proforma: fila.proforma
      ? {
          id: fila.proforma.id,
          numero: numeroProforma(fila.proforma.serie, fila.proforma.correlativo),
          estado: fila.proforma.estado,
          total: fila.proforma.total.toFixed(2),
          moneda: fila.proforma.moneda,
        }
      : null,
    cierre:
      fila.cerradaPor && fila.cerradaEn
        ? { por: fila.cerradaPor, en: fila.cerradaEn.toISOString(), motivo: fila.motivoCierre }
        : null,
    creadaPor: fila.creadaPor,
    creadaEn: fila.creadaEn.toISOString(),
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}

/** Cómo queda la solicitud en la auditoría, en textos. */
function foto(s: Solicitud) {
  return {
    cliente: `${s.cliente.numeroDocumento} ${s.cliente.nombre}`,
    vendedor: s.vendedor.nombre,
    mensaje: s.mensaje,
    estado: ETIQUETAS_ESTADOS_SOLICITUD[s.estado],
    proforma: s.proforma?.numero ?? null,
    proximaAccion: s.proximaAccion,
    proximaFecha: s.proximaFecha,
  };
}

/** Condición de cada pestaña de la bandeja. */
function condicionVista(vista: VistaBandeja, hoy: string): Prisma.SolicitudWhereInput {
  switch (vista) {
    case 'por_seguir':
      return { estado: { in: [...ESTADOS_SOLICITUD_ABIERTOS] }, proximaFecha: { lte: fecha(hoy) } };
    case 'por_cotizar':
      return { estado: 'por_cotizar' };
    case 'enviadas':
      return { estado: 'enviada' };
    case 'ganadas':
      return { estado: 'ganada' };
    case 'perdidas':
      return { estado: 'perdida' };
  }
}

/**
 * Bandeja de solicitudes por vendedor. Quien tiene "solicitudes.usar" ve y trabaja solo las
 * suyas; con "solicitudes.ver_todas", las de todos. La empresa sale de la sesión.
 */
@Injectable()
export class SolicitudesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Abiertas: la próxima acción más vieja primero (las atrasadas arriba). Cerradas: la última primero. */
  async listar(sesion: SesionValidada, filtro: FiltroSolicitudes): Promise<RespuestaSolicitudes> {
    const contexto = contextoEmpresa(sesion);
    const todas = this.veTodas(sesion);
    const hoy = diaEnLima(new Date());
    const base: Prisma.SolicitudWhereInput = {
      empresaId: contexto.empresaId,
      ...(todas
        ? filtro.vendedorId
          ? { vendedorId: filtro.vendedorId }
          : {}
        : { vendedorId: contexto.usuarioId }),
      ...(filtro.busqueda
        ? {
            OR: [
              { cliente: { nombre: { contains: filtro.busqueda, mode: 'insensitive' } } },
              { cliente: { numeroDocumento: { contains: filtro.busqueda } } },
              { mensaje: { contains: filtro.busqueda, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const where = { AND: [base, condicionVista(filtro.vista, hoy)] };
    const cerradas = filtro.vista === 'ganadas' || filtro.vista === 'perdidas';
    const orden: Prisma.SolicitudOrderByWithRelationInput[] = cerradas
      ? [{ cerradaEn: 'desc' }, { id: 'asc' }]
      : [{ proximaFecha: 'asc' }, { creadaEn: 'asc' }, { id: 'asc' }];

    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas, conteos, vendedores] = await Promise.all([
        tx.solicitud.count({ where }),
        tx.solicitud.findMany({
          where,
          select: CAMPOS,
          orderBy: orden,
          skip: (filtro.pagina - 1) * SOLICITUDES_POR_PAGINA,
          take: SOLICITUDES_POR_PAGINA,
        }),
        Promise.all(
          VISTAS_BANDEJA.map(
            async (vista) =>
              [
                vista,
                await tx.solicitud.count({ where: { AND: [base, condicionVista(vista, hoy)] } }),
              ] as const,
          ),
        ),
        todas
          ? tx.membresia.findMany({
              where: { empresaId: contexto.empresaId, activa: true },
              select: { usuario: persona },
            })
          : [],
      ]);
      return {
        elementos: filas.map((f) => aSolicitud(f, hoy)),
        total,
        pagina: filtro.pagina,
        porPagina: SOLICITUDES_POR_PAGINA,
        conteos: Object.fromEntries(conteos) as Record<VistaBandeja, number>,
        hoy,
        vendedores: vendedores
          .map((m) => m.usuario)
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Solicitud> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) =>
      aSolicitud(await this.buscar(tx, sesion, id), diaEnLima(new Date())),
    );
  }

  /**
   * Registra una solicitud: bastan cliente y mensaje. Sin próxima acción, queda "Cotizar"
   * para hoy. El mismo `idSolicitud` repetido devuelve la misma solicitud.
   */
  async crear(sesion: SesionValidada, datos: DatosSolicitud): Promise<Solicitud> {
    const contexto = contextoEmpresa(sesion);
    const hoy = diaEnLima(new Date());
    return this.bd.enEmpresa(contexto, async (tx) => {
      const repetida = await this.porSolicitud(tx, datos.idSolicitud);
      if (repetida) return aSolicitud(repetida, hoy);
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${datos.idSolicitud}, 0))`;
      const mientras = await this.porSolicitud(tx, datos.idSolicitud);
      if (mientras) return aSolicitud(mientras, hoy);

      const cliente = await tx.cliente.findUnique({
        where: { id: datos.clienteId },
        select: { activo: true, nombre: true },
      });
      if (!cliente) throw new BadRequestException('El cliente elegido no existe en esta empresa');
      if (!cliente.activo) {
        throw new BadRequestException(`El cliente ${cliente.nombre} está desactivado`);
      }
      const vendedorId = await this.vendedorPara(tx, sesion, contexto, datos.vendedorId);
      const { id } = await tx.solicitud.create({
        data: {
          empresaId: contexto.empresaId,
          clienteId: datos.clienteId,
          vendedorId,
          mensaje: datos.mensaje,
          proximaAccion: datos.proximaAccion ?? ACCION_INICIAL,
          proximaFecha: fecha(datos.proximaFecha ?? hoy),
          idSolicitud: datos.idSolicitud,
          creadaPorId: contexto.usuarioId,
        },
        select: { id: true },
      });
      const solicitud = aSolicitud(await this.buscar(tx, sesion, id), hoy);
      await this.auditar(tx, contexto, id, 'crear_solicitud', null, foto(solicitud));
      return solicitud;
    });
  }

  /** Cambia la próxima acción y su fecha. Solo en abiertas. */
  async seguir(
    sesion: SesionValidada,
    id: string,
    datos: SeguimientoSolicitud,
  ): Promise<Solicitud> {
    return this.cambiar(sesion, id, 'seguir_solicitud', (actual) => {
      this.exigirAbierta(actual);
      return { proximaAccion: datos.proximaAccion, proximaFecha: fecha(datos.proximaFecha) };
    });
  }

  /**
   * Vincula la proforma emitida que se envió al cliente: pasa a "Proforma enviada" y la
   * próxima acción, si no se escribe, es preguntar si acepta en 2 días.
   */
  async vincularProforma(
    sesion: SesionValidada,
    id: string,
    datos: ProformaSolicitud,
  ): Promise<Solicitud> {
    const hoy = diaEnLima(new Date());
    return this.cambiar(sesion, id, 'seguir_solicitud', async (actual, tx) => {
      this.exigirAbierta(actual);
      const proforma = await tx.proforma.findUnique({
        where: { id: datos.proformaId },
        select: { clienteId: true, estado: true, serie: true, correlativo: true },
      });
      if (!proforma) throw new BadRequestException('Esa proforma no existe en esta empresa');
      const numero = numeroProforma(proforma.serie, proforma.correlativo);
      if (proforma.clienteId !== actual.cliente.id) {
        throw new BadRequestException(`La proforma ${numero} es de otro cliente`);
      }
      if (!(ESTADOS_CON_PRECIO_DE_REFERENCIA as readonly string[]).includes(proforma.estado)) {
        throw new ConflictException(`Emite la proforma ${numero} antes de marcarla como enviada`);
      }
      return {
        estado: 'enviada',
        proformaId: datos.proformaId,
        proximaAccion: datos.proximaAccion ?? ACCION_TRAS_ENVIAR,
        proximaFecha: fecha(datos.proximaFecha ?? sumarDias(hoy, DIAS_TRAS_ENVIAR)),
      };
    });
  }

  /** Ganada: el cliente aceptó. Ya no tiene próxima acción. */
  async ganar(sesion: SesionValidada, id: string, nota: string | undefined): Promise<Solicitud> {
    return this.cerrar(sesion, id, 'ganada', nota ?? null);
  }

  /** Perdida, siempre con motivo. */
  async perder(sesion: SesionValidada, id: string, motivo: string): Promise<Solicitud> {
    return this.cerrar(sesion, id, 'perdida', motivo);
  }

  private async cerrar(
    sesion: SesionValidada,
    id: string,
    estado: 'ganada' | 'perdida',
    motivo: string | null,
  ): Promise<Solicitud> {
    const contexto = contextoEmpresa(sesion);
    return this.cambiar(sesion, id, 'cerrar_solicitud', (actual) => {
      this.exigirAbierta(actual);
      return {
        estado,
        proximaAccion: null,
        proximaFecha: null,
        cerradaPorId: contexto.usuarioId,
        cerradaEn: new Date(),
        motivoCierre: motivo,
      };
    });
  }

  /** Cambia la solicitud con su fila bloqueada y deja el cambio en la auditoría. */
  private async cambiar(
    sesion: SesionValidada,
    id: string,
    accion: 'seguir_solicitud' | 'cerrar_solicitud',
    cambio: (
      actual: Solicitud,
      tx: Transaccion,
    ) => Prisma.SolicitudUncheckedUpdateInput | Promise<Prisma.SolicitudUncheckedUpdateInput>,
  ): Promise<Solicitud> {
    const contexto = contextoEmpresa(sesion);
    const hoy = diaEnLima(new Date());
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aSolicitud(await this.buscar(tx, sesion, id, true), hoy);
      const datos = await cambio(actual, tx);
      await tx.solicitud.update({ where: { id }, data: datos, select: { id: true } });
      const nueva = aSolicitud(await this.buscar(tx, sesion, id), hoy);
      const [anterior, posterior] = diferencias(foto(actual), foto(nueva));
      await this.auditar(tx, contexto, id, accion, anterior, {
        ...posterior,
        ...(nueva.cierre?.motivo ? { motivo: nueva.cierre.motivo } : {}),
      });
      return nueva;
    });
  }

  private exigirAbierta(actual: Solicitud): void {
    if (!ESTADOS_SOLICITUD_ABIERTOS.includes(actual.estado)) {
      throw new ConflictException(
        `Esta solicitud ya está ${ETIQUETAS_ESTADOS_SOLICITUD[actual.estado].toLowerCase()}`,
      );
    }
  }

  private veTodas(sesion: SesionValidada): boolean {
    return sesion.permisos.includes('solicitudes.ver_todas');
  }

  /** A nombre de otro vendedor, solo quien ve las de todos; y debe ser miembro activo. */
  private async vendedorPara(
    tx: Transaccion,
    sesion: SesionValidada,
    contexto: ContextoSesion,
    vendedorId: string | undefined,
  ): Promise<string> {
    if (!vendedorId || vendedorId === contexto.usuarioId) return contexto.usuarioId;
    if (!this.veTodas(sesion)) {
      throw new BadRequestException('Solo puedes registrar solicitudes a tu nombre');
    }
    const miembro = await tx.membresia.findFirst({
      where: { empresaId: contexto.empresaId, usuarioId: vendedorId, activa: true },
      select: { usuarioId: true },
    });
    if (!miembro) throw new BadRequestException('El vendedor elegido no está en esta empresa');
    return miembro.usuarioId;
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'crear_solicitud' | 'seguir_solicitud' | 'cerrar_solicitud',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'solicitud',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }

  private async porSolicitud(tx: Transaccion, idSolicitud: string): Promise<Fila | null> {
    return tx.solicitud.findFirst({ where: { idSolicitud }, select: CAMPOS });
  }

  /**
   * Busca la solicitud en la empresa actual. Una de otro vendedor, para quien solo ve las
   * suyas, responde como si no existiera.
   */
  private async buscar(
    tx: Transaccion,
    sesion: SesionValidada,
    id: string,
    bloquear = false,
  ): Promise<Fila> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.solicitudes WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.solicitud.findFirst({
      where: { id, ...(this.veTodas(sesion) ? {} : { vendedorId: sesion.usuario.id }) },
      select: CAMPOS,
    });
    if (!fila) throw new NotFoundException('Esa solicitud no existe o no es tuya');
    return fila;
  }
}
