import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR,
  PROVEEDORES_POR_PAGINA,
  type DatosProveedor,
  type FiltroProveedores,
  type Proveedor,
  type RespuestaProveedores,
  type TipoDocumentoProveedor,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import { Prisma } from '../generated/prisma/client.js';

const CAMPOS_RESUMEN = {
  id: true,
  tipoDocumento: true,
  numeroDocumento: true,
  nombre: true,
  activo: true,
} as const satisfies Prisma.ProveedorSelect;

const CAMPOS = {
  ...CAMPOS_RESUMEN,
  direccion: true,
  contacto: true,
  telefono: true,
  correo: true,
  notas: true,
} as const satisfies Prisma.ProveedorSelect;

type Fila = Prisma.ProveedorGetPayload<{ select: typeof CAMPOS }>;

const aProveedor = (fila: Fila): Proveedor => ({
  ...fila,
  tipoDocumento: fila.tipoDocumento as TipoDocumentoProveedor,
});

/** Cómo queda el proveedor en la auditoría, en textos. */
function foto(proveedor: Proveedor) {
  return {
    documento: `${ETIQUETAS_TIPOS_DOCUMENTO_PROVEEDOR[proveedor.tipoDocumento]} ${proveedor.numeroDocumento}`,
    nombre: proveedor.nombre,
    direccion: proveedor.direccion,
    contacto: [proveedor.contacto, proveedor.telefono, proveedor.correo]
      .filter(Boolean)
      .join(' · '),
    notas: proveedor.notas,
  };
}

function documentoRepetido(proveedorId: string): ConflictException {
  return new ConflictException({
    message: 'Ya hay un proveedor con ese documento en esta empresa',
    proveedorId,
  });
}

@Injectable()
export class ProveedoresService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async listar(sesion: SesionValidada, filtro: FiltroProveedores): Promise<RespuestaProveedores> {
    const contexto = contextoEmpresa(sesion);
    const { busqueda } = filtro;
    const where: Prisma.ProveedorWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado === 'todos' ? {} : { activo: filtro.estado === 'activos' }),
      ...(busqueda
        ? {
            OR: [
              { nombre: { contains: busqueda, mode: 'insensitive' } },
              { numeroDocumento: { startsWith: busqueda.toUpperCase() } },
            ],
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.proveedor.count({ where }),
        tx.proveedor.findMany({
          where,
          select: CAMPOS_RESUMEN,
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
          skip: (filtro.pagina - 1) * PROVEEDORES_POR_PAGINA,
          take: PROVEEDORES_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map((fila) => ({
          ...fila,
          tipoDocumento: fila.tipoDocumento as TipoDocumentoProveedor,
        })),
        total,
        pagina: filtro.pagina,
        porPagina: PROVEEDORES_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Proveedor> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aProveedor(await this.buscar(tx, id)));
  }

  async crear(sesion: SesionValidada, datos: DatosProveedor): Promise<Proveedor> {
    const contexto = contextoEmpresa(sesion);
    return this.conDocumentoUnico(contexto, datos, () =>
      this.bd.enEmpresa(contexto, async (tx) => {
        await this.asegurarDocumentoLibre(tx, contexto.empresaId, datos);
        const fila = await tx.proveedor.create({
          data: { empresaId: contexto.empresaId, ...datos },
          select: CAMPOS,
        });
        const proveedor = aProveedor(fila);
        await this.auditar(tx, contexto, proveedor.id, 'crear_proveedor', null, foto(proveedor));
        return proveedor;
      }),
    );
  }

  async editar(sesion: SesionValidada, id: string, datos: DatosProveedor): Promise<Proveedor> {
    const contexto = contextoEmpresa(sesion);
    return this.conDocumentoUnico(contexto, datos, () =>
      this.bd.enEmpresa(contexto, async (tx) => {
        const actual = aProveedor(await this.buscar(tx, id, true));
        if (
          actual.tipoDocumento !== datos.tipoDocumento ||
          actual.numeroDocumento !== datos.numeroDocumento
        ) {
          await this.asegurarDocumentoLibre(tx, contexto.empresaId, datos);
        }
        const proveedor = aProveedor(
          await tx.proveedor.update({ where: { id }, data: datos, select: CAMPOS }),
        );
        const [anterior, nuevo] = diferencias(foto(actual), foto(proveedor));
        if (Object.keys(nuevo).length > 0) {
          await this.auditar(tx, contexto, id, 'editar_proveedor', anterior, nuevo);
        }
        return proveedor;
      }),
    );
  }

  async cambiarActivo(sesion: SesionValidada, id: string, activo: boolean): Promise<Proveedor> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = aProveedor(await this.buscar(tx, id, true));
      if (actual.activo === activo) return actual;
      const proveedor = aProveedor(
        await tx.proveedor.update({ where: { id }, data: { activo }, select: CAMPOS }),
      );
      await this.auditar(
        tx,
        contexto,
        id,
        activo ? 'reactivar' : 'desactivar',
        { activo: actual.activo },
        { activo },
      );
      return proveedor;
    });
  }

  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<Fila> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.proveedores WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.proveedor.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese proveedor no existe en esta empresa');
    return fila;
  }

  private async asegurarDocumentoLibre(
    tx: Transaccion,
    empresaId: string,
    datos: DatosProveedor,
  ): Promise<void> {
    const existente = await this.porDocumento(tx, empresaId, datos);
    if (existente) throw documentoRepetido(existente.id);
  }

  private porDocumento(tx: Transaccion, empresaId: string, datos: DatosProveedor) {
    return tx.proveedor.findUnique({
      where: {
        empresaId_tipoDocumento_numeroDocumento: {
          empresaId,
          tipoDocumento: datos.tipoDocumento,
          numeroDocumento: datos.numeroDocumento,
        },
      },
      select: { id: true },
    });
  }

  /** Si dos personas registran el mismo documento a la vez, la base rechaza la segunda. */
  private async conDocumentoUnico<T>(
    contexto: ContextoSesion,
    datos: DatosProveedor,
    operacion: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existente = await this.bd.enEmpresa(contexto, (tx) =>
          this.porDocumento(tx, contexto.empresaId, datos),
        );
        if (existente) throw documentoRepetido(existente.id);
      }
      throw error;
    }
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'crear_proveedor' | 'editar_proveedor' | 'desactivar' | 'reactivar',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'proveedor',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }
}
