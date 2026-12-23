import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Categoria } from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import { Prisma } from '../generated/prisma/client.js';

const NOMBRE_REPETIDO = 'Ya hay una categoría con ese nombre';

@Injectable()
export class CategoriasService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Categorías de la empresa (activas primero), con cuántos productos activos tiene cada una. */
  async listar(sesion: SesionValidada): Promise<Categoria[]> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const filas = await tx.categoria.findMany({
        where: { empresaId: contexto.empresaId },
        select: {
          id: true,
          nombre: true,
          activa: true,
          _count: { select: { productos: { where: { activo: true } } } },
        },
        orderBy: [{ activa: 'desc' }, { nombre: 'asc' }, { id: 'asc' }],
      });
      return filas.map(({ _count, ...fila }) => ({ ...fila, productos: _count.productos }));
    });
  }

  async crear(sesion: SesionValidada, nombre: string): Promise<Categoria> {
    const contexto = contextoEmpresa(sesion);
    return this.nombreUnico(() =>
      this.bd.enEmpresa(contexto, async (tx) => {
        await this.asegurarNombreLibre(tx, contexto.empresaId, nombre);
        const fila = await tx.categoria.create({
          data: { empresaId: contexto.empresaId, nombre },
          select: { id: true, nombre: true, activa: true },
        });
        return { ...fila, productos: 0 };
      }),
    );
  }

  async renombrar(sesion: SesionValidada, id: string, nombre: string): Promise<Categoria> {
    const contexto = contextoEmpresa(sesion);
    return this.nombreUnico(() =>
      this.bd.enEmpresa(contexto, async (tx) => {
        const actual = await this.buscar(tx, id);
        if (actual.nombre !== nombre) {
          await this.asegurarNombreLibre(tx, contexto.empresaId, nombre, id);
          await tx.categoria.update({ where: { id }, data: { nombre }, select: { id: true } });
        }
        return this.buscar(tx, id);
      }),
    );
  }

  async cambiarActiva(sesion: SesionValidada, id: string, activa: boolean): Promise<Categoria> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      await this.buscar(tx, id);
      await tx.categoria.update({ where: { id }, data: { activa }, select: { id: true } });
      return this.buscar(tx, id);
    });
  }

  private async buscar(tx: Transaccion, id: string): Promise<Categoria> {
    const fila = await tx.categoria.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        activa: true,
        _count: { select: { productos: { where: { activo: true } } } },
      },
    });
    if (!fila) throw new NotFoundException('Esa categoría no existe en esta empresa');
    const { _count, ...datos } = fila;
    return { ...datos, productos: _count.productos };
  }

  private async asegurarNombreLibre(
    tx: Transaccion,
    empresaId: string,
    nombre: string,
    exceptoId?: string,
  ): Promise<void> {
    const existente = await tx.categoria.findFirst({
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
}
