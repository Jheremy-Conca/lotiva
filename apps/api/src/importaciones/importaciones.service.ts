import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  codigoProducto,
  convertir,
  type Cliente,
  type FilaImportacion,
  type Producto,
  type ResultadoImportacion,
  type ResumenImportacion,
  type TipoImportacion,
  type VistaPreviaImportacion,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import {
  BaseDatosService,
  type ContextoSesion,
  type Transaccion,
} from '../base-datos/base-datos.service.js';
import {
  CAMPOS_CLIENTE,
  aCliente,
  fotoAuditoria as fotoCliente,
} from '../clientes/clientes.service.js';
import { diferencias } from '../comun/diferencias.js';
import { Prisma } from '../generated/prisma/client.js';
import { reservarNumeros } from '../productos/numeracion.js';
import {
  CAMPOS_PRODUCTO,
  aProducto,
  fotoAuditoria as fotoProducto,
  quitarPrecioSiCambiaUnidad,
} from '../productos/productos.service.js';
import {
  analizarClientes,
  claveDocumento,
  type AnalisisClientes,
  type Vendedor,
} from './analisis-clientes.js';
import {
  analizarProductos,
  claveCategoria,
  type AnalisisProductos,
  type CategoriaExistente,
} from './analisis-productos.js';
import { leerHoja, type HojaLeida } from './lectura.js';

export interface ArchivoSubido {
  buffer: Buffer;
  size: number;
  originalname: string;
}

/** Importar 5000 filas puede tardar más que una operación normal. */
const TIEMPO_MAXIMO = 120_000;

const PERMISO_POR_TIPO = {
  clientes: {
    permiso: 'clientes.editar',
    mensaje: 'No tienes permiso para crear y editar clientes',
  },
  productos: {
    permiso: 'productos.editar',
    mensaje: 'No tienes permiso para crear y editar productos',
  },
} as const;

type Analisis = AnalisisClientes | AnalisisProductos;

function resumir(filas: FilaImportacion[]): ResumenImportacion {
  const cuenta = (estado: FilaImportacion['estado']) =>
    filas.filter((fila) => fila.estado === estado).length;
  return {
    nuevos: cuenta('nuevo'),
    cambian: cuenta('cambia'),
    sinCambios: cuenta('sin_cambios'),
    errores: cuenta('error'),
  };
}

/** Nombre del archivo para mostrarlo: sin rutas y de largo razonable. */
function nombreArchivo(archivo: ArchivoSubido): string {
  // multer entrega el nombre en latin1; se pasa a UTF-8 para no romper las tildes.
  const nombre = Buffer.from(archivo.originalname, 'latin1').toString('utf8');
  return (nombre.split(/[\\/]/).pop() ?? '').slice(0, 200) || 'archivo.xlsx';
}

@Injectable()
export class ImportacionesService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  /** Revisa el archivo fila por fila. No guarda nada. */
  async vistaPrevia(
    sesion: SesionValidada,
    tipo: TipoImportacion,
    archivo: ArchivoSubido | undefined,
  ): Promise<VistaPreviaImportacion> {
    const contexto = this.autorizar(sesion, tipo);
    const { datos, huella, hoja } = await this.leer(tipo, archivo);
    return this.bd.enEmpresa(
      contexto,
      async (tx) => {
        const analisis = await this.analizar(tx, contexto, tipo, hoja, false);
        const previa = await tx.importacion.findUnique({
          where: { empresaId_tipo_huella: { empresaId: contexto.empresaId, tipo, huella } },
          select: { creadoEn: true, usuario: { select: { nombre: true } } },
        });
        return {
          tipo,
          huella,
          archivo: nombreArchivo(datos),
          resumen: resumir(analisis.filas),
          filas: analisis.filas,
          avisos: hoja.avisos,
          yaImportado: previa
            ? { fecha: previa.creadoEn.toISOString(), usuario: previa.usuario.nombre }
            : null,
        };
      },
      { tiempoMaximo: TIEMPO_MAXIMO },
    );
  }

  /**
   * Guarda todo o nada. Vuelve a revisar el archivo dentro de la transacción,
   * con las filas que cambia bloqueadas, y registra su huella: el mismo archivo
   * no se importa dos veces.
   */
  async confirmar(
    sesion: SesionValidada,
    tipo: TipoImportacion,
    archivo: ArchivoSubido | undefined,
    huellaRevisada: string,
  ): Promise<ResultadoImportacion> {
    const contexto = this.autorizar(sesion, tipo);
    const { datos, huella, hoja } = await this.leer(tipo, archivo);
    if (huella !== huellaRevisada) {
      throw new BadRequestException('El archivo no es el que se revisó. Vuelve a revisarlo');
    }
    try {
      return await this.bd.enEmpresa(
        contexto,
        async (tx) => {
          // Una importación del mismo tipo a la vez por empresa.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`importacion:${contexto.empresaId}:${tipo}`}, 0))`;
          const previa = await tx.importacion.findUnique({
            where: { empresaId_tipo_huella: { empresaId: contexto.empresaId, tipo, huella } },
            select: { id: true },
          });
          if (previa) throw new ConflictException('Este archivo ya se importó');

          const analisis = await this.analizar(tx, contexto, tipo, hoja, true);
          const resumen = resumir(analisis.filas);
          if (resumen.errores > 0) {
            throw new BadRequestException(
              'El archivo tiene filas con errores. Corrígelas y vuelve a revisarlo',
            );
          }
          if (resumen.nuevos + resumen.cambian === 0) {
            throw new BadRequestException('No hay nada que importar: ninguna fila trae cambios');
          }

          if ('categoriasNuevas' in analisis) {
            await this.guardarProductos(tx, contexto, analisis);
          } else {
            await this.guardarClientes(tx, contexto, analisis);
          }

          const { id } = await tx.importacion.create({
            data: {
              ...contexto,
              tipo,
              huella,
              archivo: nombreArchivo(datos),
              nuevos: resumen.nuevos,
              actualizados: resumen.cambian,
              sinCambios: resumen.sinCambios,
            },
            select: { id: true },
          });
          return { id, resumen };
        },
        { tiempoMaximo: TIEMPO_MAXIMO },
      );
    } catch (error) {
      // Otra persona registró el mismo documento o categoría mientras tanto.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Otra persona cambió datos mientras importabas. Vuelve a revisar el archivo',
        );
      }
      throw error;
    }
  }

  /** Además del permiso de importar, hay que poder crear y editar lo que se importa. */
  private autorizar(sesion: SesionValidada, tipo: TipoImportacion): ContextoSesion {
    const { permiso, mensaje } = PERMISO_POR_TIPO[tipo];
    if (!sesion.permisos.includes(permiso)) throw new ForbiddenException(mensaje);
    return contextoEmpresa(sesion);
  }

  private async leer<T extends TipoImportacion>(
    tipo: T,
    archivo: ArchivoSubido | undefined,
  ): Promise<{ datos: ArchivoSubido; huella: string; hoja: HojaLeida<T> }> {
    if (!archivo || archivo.size === 0) throw new BadRequestException('Elige un archivo de Excel');
    const huella = createHash('sha256').update(archivo.buffer).digest('hex');
    return { datos: archivo, huella, hoja: await leerHoja(tipo, archivo.buffer) };
  }

  private async analizar(
    tx: Transaccion,
    contexto: ContextoSesion,
    tipo: TipoImportacion,
    hoja: HojaLeida<TipoImportacion>,
    bloquear: boolean,
  ): Promise<Analisis> {
    return tipo === 'clientes'
      ? this.analizarClientes(tx, contexto, hoja, bloquear)
      : this.analizarProductos(tx, contexto, hoja, bloquear);
  }

  // Clientes ----------------------------------------------------------------------

  private async analizarClientes(
    tx: Transaccion,
    contexto: ContextoSesion,
    hoja: HojaLeida<'clientes'>,
    bloquear: boolean,
  ): Promise<AnalisisClientes> {
    const numeros = [
      ...new Set(
        hoja.filas.flatMap((f) => {
          const texto = f.celdas.numeroDocumento?.texto.replace(/\s/g, '');
          // Un DNI escrito como número pierde los ceros de la izquierda.
          return texto ? [texto, texto.padStart(8, '0')] : [];
        }),
      ),
    ];
    if (bloquear && numeros.length > 0) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.clientes WHERE numero_documento = ANY(${numeros}::text[]) FOR UPDATE`;
    }
    const [filas, miembros] = await Promise.all([
      tx.cliente.findMany({
        where: { empresaId: contexto.empresaId, numeroDocumento: { in: numeros } },
        select: CAMPOS_CLIENTE,
      }),
      tx.membresia.findMany({
        where: { empresaId: contexto.empresaId, activa: true },
        select: { usuario: { select: { id: true, nombre: true, correo: true } } },
      }),
    ]);
    const existentes = new Map<string, Cliente>(
      filas.map((fila) => {
        const cliente = aCliente(fila);
        return [claveDocumento(cliente.tipoDocumento, cliente.numeroDocumento), cliente];
      }),
    );
    const vendedores = new Map<string, Vendedor>(
      miembros.map(({ usuario }) => [
        usuario.correo.toLowerCase(),
        { id: usuario.id, nombre: usuario.nombre },
      ]),
    );
    return analizarClientes(hoja.filas, existentes, vendedores);
  }

  private async guardarClientes(
    tx: Transaccion,
    contexto: ContextoSesion,
    { operaciones }: AnalisisClientes,
  ): Promise<void> {
    const { empresaId } = contexto;
    const nuevos = operaciones.flatMap((op) =>
      op.tipo === 'crear' ? [{ ...op, id: randomUUID() }] : [],
    );
    await tx.cliente.createMany({
      data: nuevos.map(({ id, datos }) => ({
        id,
        empresaId,
        tipoDocumento: datos.tipoDocumento,
        numeroDocumento: datos.numeroDocumento,
        nombre: datos.nombre,
        direccion: datos.direccion,
        vendedorId: datos.vendedorId,
        notas: datos.notas,
      })),
    });

    const contactos: Prisma.ClienteContactoCreateManyInput[] = nuevos.flatMap(({ id, datos }) =>
      datos.contactos.map((contacto, orden) => ({ empresaId, clienteId: id, orden, ...contacto })),
    );
    const auditoria: Prisma.AuditoriaCreateManyInput[] = nuevos.map(({ id, despues }) => ({
      ...contexto,
      entidad: 'cliente',
      entidadId: id,
      accion: 'crear_cliente',
      valorNuevo: fotoCliente(despues),
    }));

    for (const op of operaciones) {
      if (op.tipo !== 'editar') continue;
      const { id } = op.actual;
      await tx.cliente.update({
        where: { id },
        data: {
          nombre: op.datos.nombre,
          direccion: op.datos.direccion,
          vendedorId: op.datos.vendedorId,
          notas: op.datos.notas,
        },
        select: { id: true },
      });
      op.contactosNuevos.forEach((contacto, i) => {
        contactos.push({
          empresaId,
          clienteId: id,
          orden: op.actual.contactos.length + i,
          ...contacto,
        });
      });
      const [anterior, nuevo] = diferencias(fotoCliente(op.actual), fotoCliente(op.despues));
      auditoria.push({
        ...contexto,
        entidad: 'cliente',
        entidadId: id,
        accion: 'editar_cliente',
        valorAnterior: anterior,
        valorNuevo: nuevo,
      });
    }

    await tx.clienteContacto.createMany({ data: contactos });
    await tx.auditoria.createMany({ data: auditoria });
  }

  // Productos ---------------------------------------------------------------------

  private async analizarProductos(
    tx: Transaccion,
    contexto: ContextoSesion,
    hoja: HojaLeida<'productos'>,
    bloquear: boolean,
  ): Promise<AnalisisProductos> {
    const codigos = [
      ...new Set(
        hoja.filas.flatMap((f) => (f.celdas.codigo ? [f.celdas.codigo.texto.toUpperCase()] : [])),
      ),
    ];
    if (bloquear && codigos.length > 0) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.productos WHERE codigo = ANY(${codigos}::text[]) FOR UPDATE`;
    }
    const [filas, categorias, nombres] = await Promise.all([
      tx.producto.findMany({
        where: { empresaId: contexto.empresaId, codigo: { in: codigos } },
        select: CAMPOS_PRODUCTO,
      }),
      tx.categoria.findMany({
        where: { empresaId: contexto.empresaId },
        select: { id: true, nombre: true, activa: true },
      }),
      tx.producto.findMany({
        where: { empresaId: contexto.empresaId },
        select: { codigo: true, nombre: true },
        orderBy: { codigo: 'asc' },
      }),
    ]);
    const existentes = new Map<string, Producto>(
      filas.map((fila) => [fila.codigo, aProducto(fila)]),
    );
    const porNombre = new Map<string, CategoriaExistente>(
      categorias.map((c) => [claveCategoria(c.nombre), c]),
    );
    return analizarProductos(hoja.filas, existentes, porNombre, nombres);
  }

  private async guardarProductos(
    tx: Transaccion,
    contexto: ContextoSesion,
    { operaciones, categoriasNuevas }: AnalisisProductos,
  ): Promise<void> {
    const { empresaId } = contexto;

    const idsCategorias = new Map<string, { id: string; nombre: string }>(
      categoriasNuevas.map((nombre) => [claveCategoria(nombre), { id: randomUUID(), nombre }]),
    );
    await tx.categoria.createMany({
      data: [...idsCategorias.values()].map(({ id, nombre }) => ({ id, empresaId, nombre })),
    });
    const categoriaDe = (plan: (typeof operaciones)[number]['categoria']) => {
      if (plan === null) return null;
      if ('id' in plan) return plan;
      const creada = idsCategorias.get(claveCategoria(plan.nueva));
      if (!creada) throw new Error('Categoría nueva sin crear');
      return creada;
    };

    const nuevos = operaciones.flatMap((op) => (op.tipo === 'crear' ? [op] : []));
    const primero =
      nuevos.length > 0 ? await reservarNumeros(tx, empresaId, 'producto', nuevos.length) : 0;
    const creados = nuevos.map((op, i) => {
      const categoria = categoriaDe(op.categoria);
      const producto: Producto = {
        id: randomUUID(),
        codigo: codigoProducto(primero + i),
        nombre: op.datos.nombre,
        categoria,
        unidadBase: op.datos.unidadBase,
        activo: true,
        precioLista: null,
        presentaciones: op.datos.presentaciones.map((p) => ({
          ...p,
          id: '',
          cantidadBase: convertir(p.cantidad, p.unidad, op.datos.unidadBase),
        })),
      };
      return producto;
    });
    await tx.producto.createMany({
      data: creados.map((p) => ({
        id: p.id,
        empresaId,
        codigo: p.codigo,
        nombre: p.nombre,
        categoriaId: p.categoria?.id ?? null,
        unidadBase: p.unidadBase,
      })),
    });

    const presentaciones: Prisma.PresentacionCreateManyInput[] = creados.flatMap((p) =>
      p.presentaciones.map(({ nombre, cantidad, unidad }, orden) => ({
        empresaId,
        productoId: p.id,
        orden,
        nombre,
        cantidad,
        unidad,
      })),
    );
    const auditoria: Prisma.AuditoriaCreateManyInput[] = creados.map((p) => ({
      ...contexto,
      entidad: 'producto',
      entidadId: p.id,
      accion: 'crear_producto',
      valorNuevo: fotoProducto(p),
    }));

    for (const op of operaciones) {
      if (op.tipo !== 'editar') continue;
      const { id } = op.actual;
      const categoria = categoriaDe(op.categoria);
      await quitarPrecioSiCambiaUnidad(tx, contexto, op.actual, op.datos.unidadBase);
      await tx.producto.update({
        where: { id },
        data: {
          nombre: op.datos.nombre,
          categoriaId: categoria?.id ?? null,
          unidadBase: op.datos.unidadBase,
        },
        select: { id: true },
      });
      if (op.cambiaPresentaciones) {
        await tx.presentacion.deleteMany({ where: { empresaId, productoId: id } });
        op.datos.presentaciones.forEach(({ nombre, cantidad, unidad }, orden) => {
          presentaciones.push({ empresaId, productoId: id, orden, nombre, cantidad, unidad });
        });
      }
      const despues: Producto = {
        ...op.actual,
        nombre: op.datos.nombre,
        categoria,
        unidadBase: op.datos.unidadBase,
        presentaciones: op.datos.presentaciones.map((p) => ({
          ...p,
          id: '',
          cantidadBase: convertir(p.cantidad, p.unidad, op.datos.unidadBase),
        })),
      };
      const [anterior, nuevo] = diferencias(fotoProducto(op.actual), fotoProducto(despues));
      auditoria.push({
        ...contexto,
        entidad: 'producto',
        entidadId: id,
        accion: 'editar_producto',
        valorAnterior: anterior,
        valorNuevo: nuevo,
      });
    }

    await tx.presentacion.createMany({ data: presentaciones });
    await tx.auditoria.createMany({ data: auditoria });
  }
}
