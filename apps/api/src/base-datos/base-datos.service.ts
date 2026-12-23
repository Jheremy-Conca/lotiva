import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { PrismaClient, type Prisma } from '../generated/prisma/client.js';

/** Datos de la sesión validada. Nunca vienen de lo que envía el navegador. */
export interface ContextoSesion {
  empresaId: string;
  usuarioId: string;
}

export type Transaccion = Prisma.TransactionClient;

const uuid = z.uuid();

/**
 * Único acceso a la base de datos desde la API.
 *
 * Cada operación corre en una transacción que fija la empresa y el usuario de
 * la sesión (`app.empresa_id`, `app.usuario_id`). Las políticas RLS de
 * PostgreSQL usan esos valores: aunque una consulta olvide filtrar por
 * empresa, la base de datos no devuelve filas de otra.
 */
export class BaseDatosService implements OnModuleInit, OnModuleDestroy {
  private readonly cliente: PrismaClient;

  constructor(urlConexion: string) {
    this.cliente = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlConexion }) });
  }

  async onModuleInit(): Promise<void> {
    await this.verificarConexion();
  }

  async onModuleDestroy(): Promise<void> {
    await this.cliente.$disconnect();
  }

  /**
   * Ejecuta `operacion` con los datos de la empresa activa de la sesión.
   * `tiempoMaximo` (ms) solo se amplía en operaciones grandes, como importar un Excel.
   */
  async enEmpresa<T>(
    contexto: ContextoSesion,
    operacion: (tx: Transaccion) => Promise<T>,
    opciones: { tiempoMaximo?: number } = {},
  ): Promise<T> {
    const empresaId = uuid.parse(contexto.empresaId);
    const usuarioId = uuid.parse(contexto.usuarioId);
    return this.cliente.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.empresa_id', ${empresaId}, true), set_config('app.usuario_id', ${usuarioId}, true)`;
        return operacion(tx);
      },
      opciones.tiempoMaximo === undefined ? undefined : { timeout: opciones.tiempoMaximo },
    );
  }

  /**
   * Ejecuta `operacion` solo con el usuario, sin empresa activa. Sirve para
   * listar las empresas del usuario y elegir una.
   */
  async comoUsuario<T>(usuarioId: string, operacion: (tx: Transaccion) => Promise<T>): Promise<T> {
    const id = uuid.parse(usuarioId);
    return this.cliente.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.usuario_id', ${id}, true)`;
      return operacion(tx);
    });
  }

  /** Falla si la conexión puede saltarse RLS (superusuario, BYPASSRLS o dueña de tablas). */
  async verificarConexion(): Promise<void> {
    const [rol] = await this.cliente.$queryRaw<
      { rolsuper: boolean; rolbypassrls: boolean; tablas_propias: bigint }[]
    >`
      SELECT r.rolsuper, r.rolbypassrls,
             (SELECT count(*) FROM pg_tables t
               WHERE t.schemaname = 'lotiva' AND t.tableowner = current_user) AS tablas_propias
        FROM pg_roles r
       WHERE r.rolname = current_user`;
    if (!rol || rol.rolsuper || rol.rolbypassrls || rol.tablas_propias > 0n) {
      throw new Error(
        'La conexión de la API puede saltarse RLS. Usa el rol lotiva_api en DATABASE_URL_API.',
      );
    }
  }
}
