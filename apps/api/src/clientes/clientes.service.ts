import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CLIENTES_POR_PAGINA,
  ETIQUETAS_TIPOS_DOCUMENTO,
  type Cliente,
  type DatosCliente,
  type FiltroClientes,
  type RespuestaClientes,
  type TipoDocumento,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import { Prisma } from '../generated/prisma/client.js';

const CAMPOS_RESUMEN = {
  id: true,
  tipoDocumento: true,
  numeroDocumento: true,
  nombre: true,
  activo: true,
  vendedor: { select: { usuario: { select: { id: true, nombre: true } } } },
} as const satisfies Prisma.ClienteSelect;

const CAMPOS_CLIENTE = {
  ...CAMPOS_RESUMEN,
  direccion: true,
  notas: true,
  contactos: {
    select: { id: true, nombre: true, telefono: true, correo: true },
    orderBy: { orden: 'asc' },
  },
} as const satisfies Prisma.ClienteSelect;

type FilaResumen = Prisma.ClienteGetPayload<{ select: typeof CAMPOS_RESUMEN }>;
type FilaCliente = Prisma.ClienteGetPayload<{ select: typeof CAMPOS_CLIENTE }>;

function aResumen(fila: FilaResumen) {
  return {
    id: fila.id,
    tipoDocumento: fila.tipoDocumento as TipoDocumento,
    numeroDocumento: fila.numeroDocumento,
    nombre: fila.nombre,
    vendedor: fila.vendedor?.usuario ?? null,
    activo: fila.activo,
  };
}

function aCliente(fila: FilaCliente): Cliente {
  return {
    ...aResumen(fila),
    direccion: fila.direccion,
    notas: fila.notas,
    contactos: fila.contactos,
  };
}

/**
 * Cómo queda el cliente en la auditoría: en textos, para mostrar el antes y el
 * después aunque el vendedor o los contactos cambien más adelante.
 */
function fotoAuditoria(cliente: Cliente) {
  return {
    documento: `${ETIQUETAS_TIPOS_DOCUMENTO[cliente.tipoDocumento]} ${cliente.numeroDocumento}`,
    nombre: cliente.nombre,
    direccion: cliente.direccion,
    vendedor: cliente.vendedor?.nombre ?? null,
    notas: cliente.notas,
    contactos: cliente.contactos
      .map((c) => [c.nombre, c.telefono, c.correo].filter(Boolean).join(' · '))
      .join('; '),
  };
}

type Foto = ReturnType<typeof fotoAuditoria>;

/** Solo los campos que cambiaron, antes y después. */
function diferencias(antes: Foto, despues: Foto): [Partial<Foto>, Partial<Foto>] {
  const anterior: Record<string, unknown> = {};
  const nuevo: Record<string, unknown> = {};
  for (const clave of Object.keys(antes) as (keyof Foto)[]) {
    if (antes[clave] !== despues[clave]) {
      anterior[clave] = antes[clave];
      nuevo[clave] = despues[clave];
    }
  }
  return [anterior, nuevo];
}

function documentoRepetido(clienteId: string): ConflictException {
  return new ConflictException({
    message: 'Ya hay un cliente con ese documento en esta empresa',
    clienteId,
  });
}

@Injectable()
export class ClientesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Clientes de la empresa activa, por nombre. */
  async listar(sesion: SesionValidada, filtro: FiltroClientes): Promise<RespuestaClientes> {
    const contexto = contextoEmpresa(sesion);
    const { busqueda } = filtro;
    const where: Prisma.ClienteWhereInput = {
      empresaId: contexto.empresaId,
      ...(filtro.estado === 'todos' ? {} : { activo: filtro.estado === 'activos' }),
      ...(filtro.vendedorId ? { vendedorId: filtro.vendedorId } : {}),
      ...(busqueda
        ? {
            OR: [
              { nombre: { contains: busqueda, mode: 'insensitive' } },
              { numeroDocumento: { startsWith: busqueda } },
            ],
          }
        : {}),
    };
    return this.bd.enEmpresa(contexto, async (tx) => {
      const [total, filas] = await Promise.all([
        tx.cliente.count({ where }),
        tx.cliente.findMany({
          where,
          select: CAMPOS_RESUMEN,
          orderBy: [{ nombre: 'asc' }, { id: 'asc' }],
          skip: (filtro.pagina - 1) * CLIENTES_POR_PAGINA,
          take: CLIENTES_POR_PAGINA,
        }),
      ]);
      return {
        elementos: filas.map(aResumen),
        total,
        pagina: filtro.pagina,
        porPagina: CLIENTES_POR_PAGINA,
      };
    });
  }

  async obtener(sesion: SesionValidada, id: string): Promise<Cliente> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => aCliente(await this.buscar(tx, id)));
  }

  /** Miembros activos de la empresa, para asignarlos como vendedor. */
  async vendedores(sesion: SesionValidada): Promise<{ id: string; nombre: string }[]> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const filas = await tx.membresia.findMany({
        where: { empresaId: contexto.empresaId, activa: true },
        select: { usuario: { select: { id: true, nombre: true } } },
        orderBy: [{ usuario: { nombre: 'asc' } }, { usuarioId: 'asc' }],
      });
      return filas.map((fila) => fila.usuario);
    });
  }

  async crear(sesion: SesionValidada, datos: DatosCliente): Promise<Cliente> {
    const contexto = contextoEmpresa(sesion);
    return this.conDocumentoUnico(contexto, datos, () =>
      this.bd.enEmpresa(contexto, async (tx) => {
        await this.asegurarDocumentoLibre(tx, contexto.empresaId, datos);
        if (datos.vendedorId) await this.asegurarVendedor(tx, contexto.empresaId, datos.vendedorId);
        const { id } = await tx.cliente.create({
          data: {
            empresaId: contexto.empresaId,
            tipoDocumento: datos.tipoDocumento,
            numeroDocumento: datos.numeroDocumento,
            nombre: datos.nombre,
            direccion: datos.direccion,
            vendedorId: datos.vendedorId,
            notas: datos.notas,
          },
          select: { id: true },
        });
        await this.guardarContactos(tx, contexto.empresaId, id, datos);
        const cliente = aCliente(await this.buscar(tx, id));
        await tx.auditoria.create({
          data: {
            ...contexto,
            entidad: 'cliente',
            entidadId: id,
            accion: 'crear_cliente',
            valorNuevo: fotoAuditoria(cliente),
          },
          select: { id: true },
        });
        return cliente;
      }),
    );
  }

  async editar(sesion: SesionValidada, id: string, datos: DatosCliente): Promise<Cliente> {
    const contexto = contextoEmpresa(sesion);
    return this.conDocumentoUnico(contexto, datos, () =>
      this.bd.enEmpresa(contexto, async (tx) => {
        const actual = aCliente(await this.buscar(tx, id, true));
        if (
          actual.tipoDocumento !== datos.tipoDocumento ||
          actual.numeroDocumento !== datos.numeroDocumento
        ) {
          await this.asegurarDocumentoLibre(tx, contexto.empresaId, datos);
        }
        if (datos.vendedorId && datos.vendedorId !== actual.vendedor?.id) {
          await this.asegurarVendedor(tx, contexto.empresaId, datos.vendedorId);
        }
        await tx.cliente.update({
          where: { id },
          data: {
            tipoDocumento: datos.tipoDocumento,
            numeroDocumento: datos.numeroDocumento,
            nombre: datos.nombre,
            direccion: datos.direccion,
            vendedorId: datos.vendedorId,
            notas: datos.notas,
          },
          select: { id: true },
        });
        await tx.clienteContacto.deleteMany({
          where: { empresaId: contexto.empresaId, clienteId: id },
        });
        await this.guardarContactos(tx, contexto.empresaId, id, datos);
        const cliente = aCliente(await this.buscar(tx, id));

        const [anterior, nuevo] = diferencias(fotoAuditoria(actual), fotoAuditoria(cliente));
        if (Object.keys(nuevo).length > 0) {
          await tx.auditoria.create({
            data: {
              ...contexto,
              entidad: 'cliente',
              entidadId: id,
              accion: 'editar_cliente',
              valorAnterior: anterior,
              valorNuevo: nuevo,
            },
            select: { id: true },
          });
        }
        return cliente;
      }),
    );
  }

  async cambiarActivo(sesion: SesionValidada, id: string, activo: boolean): Promise<Cliente> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.buscar(tx, id, true);
      if (actual.activo === activo) return aCliente(actual);
      await tx.cliente.update({ where: { id }, data: { activo }, select: { id: true } });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'cliente',
          entidadId: id,
          accion: activo ? 'reactivar' : 'desactivar',
          valorAnterior: { activo: actual.activo },
          valorNuevo: { activo },
        },
        select: { id: true },
      });
      return aCliente(await this.buscar(tx, id));
    });
  }

  /** Busca el cliente en la empresa actual. Con `bloquear`, lo reserva hasta terminar. */
  private async buscar(tx: Transaccion, id: string, bloquear = false): Promise<FilaCliente> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.clientes WHERE id = ${id}::uuid FOR UPDATE`;
    }
    const fila = await tx.cliente.findUnique({ where: { id }, select: CAMPOS_CLIENTE });
    if (!fila) throw new NotFoundException('Ese cliente no existe en esta empresa');
    return fila;
  }

  private async asegurarDocumentoLibre(
    tx: Transaccion,
    empresaId: string,
    datos: DatosCliente,
  ): Promise<void> {
    const existente = await tx.cliente.findUnique({
      where: {
        empresaId_tipoDocumento_numeroDocumento: {
          empresaId,
          tipoDocumento: datos.tipoDocumento,
          numeroDocumento: datos.numeroDocumento,
        },
      },
      select: { id: true },
    });
    if (existente) throw documentoRepetido(existente.id);
  }

  private async asegurarVendedor(
    tx: Transaccion,
    empresaId: string,
    usuarioId: string,
  ): Promise<void> {
    const membresia = await tx.membresia.findUnique({
      where: { empresaId_usuarioId: { empresaId, usuarioId } },
      select: { activa: true },
    });
    if (!membresia?.activa) {
      throw new BadRequestException('El vendedor elegido no es miembro activo de esta empresa');
    }
  }

  private async guardarContactos(
    tx: Transaccion,
    empresaId: string,
    clienteId: string,
    datos: DatosCliente,
  ): Promise<void> {
    if (datos.contactos.length === 0) return;
    await tx.clienteContacto.createMany({
      data: datos.contactos.map((contacto, orden) => ({
        empresaId,
        clienteId,
        orden,
        ...contacto,
      })),
    });
  }

  /**
   * Si dos personas registran el mismo documento a la vez, la base rechaza la
   * segunda (índice único). Se responde igual que cuando ya existía.
   */
  private async conDocumentoUnico<T>(
    contexto: { empresaId: string; usuarioId: string },
    datos: DatosCliente,
    operacion: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existente = await this.bd.enEmpresa(contexto, (tx) =>
          tx.cliente.findUnique({
            where: {
              empresaId_tipoDocumento_numeroDocumento: {
                empresaId: contexto.empresaId,
                tipoDocumento: datos.tipoDocumento,
                numeroDocumento: datos.numeroDocumento,
              },
            },
            select: { id: true },
          }),
        );
        if (existente) throw documentoRepetido(existente.id);
      }
      throw error;
    }
  }
}
