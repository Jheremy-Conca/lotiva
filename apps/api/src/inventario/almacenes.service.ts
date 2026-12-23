import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Almacen, DatosAlmacen } from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import { Prisma } from '../generated/prisma/client.js';

const NOMBRE_REPETIDO = 'Ya hay un almacén con ese nombre en esta empresa';

const CAMPOS = {
  id: true,
  nombre: true,
  direccion: true,
  activo: true,
} as const satisfies Prisma.AlmacenSelect;

/** Cómo queda el almacén en la auditoría. */
const foto = (almacen: Almacen) => ({ nombre: almacen.nombre, direccion: almacen.direccion });

@Injectable()
export class AlmacenesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Todos los almacenes de la empresa: primero los activos, por nombre. */
  async listar(sesion: SesionValidada): Promise<Almacen[]> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, (tx) =>
      tx.almacen.findMany({
        where: { empresaId: contexto.empresaId },
        select: CAMPOS,
        orderBy: [{ activo: 'desc' }, { nombre: 'asc' }, { id: 'asc' }],
      }),
    );
  }

  async crear(sesion: SesionValidada, datos: DatosAlmacen): Promise<Almacen> {
    const contexto = contextoEmpresa(sesion);
    return this.nombreUnico(() =>
      this.bd.enEmpresa(contexto, async (tx) => {
        await this.asegurarNombreLibre(tx, contexto.empresaId, datos.nombre);
        const almacen = await tx.almacen.create({
          data: { empresaId: contexto.empresaId, ...datos },
          select: CAMPOS,
        });
        await this.auditar(tx, contexto, almacen.id, 'crear_almacen', null, foto(almacen));
        return almacen;
      }),
    );
  }

  async editar(sesion: SesionValidada, id: string, datos: DatosAlmacen): Promise<Almacen> {
    const contexto = contextoEmpresa(sesion);
    return this.nombreUnico(() =>
      this.bd.enEmpresa(contexto, async (tx) => {
        const actual = await this.buscar(tx, id, true);
        await this.asegurarNombreLibre(tx, contexto.empresaId, datos.nombre, id);
        const almacen = await tx.almacen.update({ where: { id }, data: datos, select: CAMPOS });
        const [anterior, nuevo] = diferencias(foto(actual), foto(almacen));
        if (Object.keys(nuevo).length > 0) {
          await this.auditar(tx, contexto, id, 'editar_almacen', anterior, nuevo);
        }
        return almacen;
      }),
    );
  }

  /** Desactivar no borra nada: el almacén deja de ofrecerse para nuevos movimientos. */
  async cambiarActivo(sesion: SesionValidada, id: string, activo: boolean): Promise<Almacen> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id, true);
      if (actual.activo === activo) return actual;
      if (!activo) {
        const otrosActivos = await tx.almacen.count({
          where: { empresaId: contexto.empresaId, activo: true, id: { not: id } },
        });
        if (otrosActivos === 0) {
          throw new ConflictException('La empresa necesita al menos un almacén activo');
        }
      }
      const almacen = await tx.almacen.update({ where: { id }, data: { activo }, select: CAMPOS });
      await this.auditar(
        tx,
        contexto,
        id,
        activo ? 'reactivar' : 'desactivar',
        { activo: actual.activo },
        { activo },
      );
      return almacen;
    });
  }

  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<Almacen> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.almacenes WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.almacen.findUnique({ where: { id }, select: CAMPOS });
    if (!fila) throw new NotFoundException('Ese almacén no existe en esta empresa');
    return fila;
  }

  private async asegurarNombreLibre(
    tx: Transaccion,
    empresaId: string,
    nombre: string,
    exceptoId?: string,
  ): Promise<void> {
    const existente = await tx.almacen.findFirst({
      where: {
        empresaId,
        nombre: { equals: nombre, mode: 'insensitive' },
        ...(exceptoId ? { id: { not: exceptoId } } : {}),
      },
      select: { id: true },
    });
    if (existente) throw new ConflictException(NOMBRE_REPETIDO);
  }

  /** Si dos personas crean el mismo nombre a la vez, la base rechaza el segundo. */
  private async nombreUnico<T>(operacion: () => Promise<T>): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(NOMBRE_REPETIDO);
      }
      throw error;
    }
  }

  private async auditar(
    tx: Transaccion,
    contexto: ContextoSesion,
    id: string,
    accion: 'crear_almacen' | 'editar_almacen' | 'desactivar' | 'reactivar',
    anterior: Prisma.InputJsonValue | null,
    nuevo: Prisma.InputJsonValue,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        ...contexto,
        entidad: 'almacen',
        entidadId: id,
        accion,
        ...(anterior === null ? {} : { valorAnterior: anterior }),
        valorNuevo: nuevo,
      },
      select: { id: true },
    });
  }
}
