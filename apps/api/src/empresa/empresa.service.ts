import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  LOGO_TAMANO_MAXIMO,
  type CambioEmpresa,
  type CambioOpcionesVentas,
  type DatosEmpresa,
  type OpcionesInventario,
  type OpcionesVentas,
} from '@lotiva/shared';
import { randomUUID } from 'node:crypto';
import { AlmacenArchivos, type Archivo } from '../archivos/almacen-archivos.js';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';
import { idDeLogo } from './logo.js';
import { leerOpcionesVentas } from './opciones-ventas.js';
import { detectarTipoImagen } from './tipo-imagen.js';

const CAMPOS = {
  id: true,
  ruc: true,
  razonSocial: true,
  nombreComercial: true,
  direccion: true,
  logoRuta: true,
  vencimientoObligatorio: true,
} as const;

type FilaEmpresa = Omit<DatosEmpresa, 'logoId'> & { logoRuta: string | null };

function aDatos({ logoRuta, ...fila }: FilaEmpresa): DatosEmpresa {
  return { ...fila, logoId: idDeLogo(logoRuta) };
}

export interface ArchivoSubido {
  buffer: Buffer;
  size: number;
}

@Injectable()
export class EmpresaService {
  private readonly registro = new Logger(EmpresaService.name);

  constructor(
    @Inject(BaseDatosService) private readonly bd: BaseDatosService,
    @Inject(AlmacenArchivos) private readonly almacen: AlmacenArchivos,
  ) {}

  async ver(sesion: SesionValidada): Promise<DatosEmpresa> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) =>
      aDatos(await this.leer(tx, contexto.empresaId)),
    );
  }

  /** Opciones de inventario (paso 5b): si todo ingreso de stock pide vencimiento. */
  async opcionesInventario(
    sesion: SesionValidada,
    opciones: OpcionesInventario,
  ): Promise<DatosEmpresa> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.leer(tx, contexto.empresaId, true);
      if (actual.vencimientoObligatorio === opciones.vencimientoObligatorio) return aDatos(actual);
      const nuevo = await tx.empresa.update({
        where: { id: contexto.empresaId },
        data: { vencimientoObligatorio: opciones.vencimientoObligatorio },
        select: CAMPOS,
      });
      const texto = (valor: boolean) => (valor ? 'Obligatorio' : 'Opcional');
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'empresa',
          entidadId: contexto.empresaId,
          accion: 'configurar_inventario',
          valorAnterior: { vencimiento: texto(actual.vencimientoObligatorio) },
          valorNuevo: { vencimiento: texto(opciones.vencimientoObligatorio) },
        },
        select: { id: true },
      });
      return aDatos(nuevo);
    });
  }

  /** Opciones de ventas (etapa 3b): tope de descuento y días de los avisos. */
  async verOpcionesVentas(sesion: SesionValidada): Promise<OpcionesVentas> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, (tx) => leerOpcionesVentas(tx, contexto.empresaId));
  }

  /** Guarda las opciones de ventas. En la auditoría quedan solo las que cambiaron. */
  async opcionesVentas(
    sesion: SesionValidada,
    cambio: CambioOpcionesVentas,
  ): Promise<OpcionesVentas> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      await this.leer(tx, contexto.empresaId, true);
      const actual = await leerOpcionesVentas(tx, contexto.empresaId);
      await tx.configuracionVentas.upsert({
        where: { empresaId: contexto.empresaId },
        create: { empresaId: contexto.empresaId, ...cambio },
        update: cambio,
        select: { empresaId: true },
      });
      const nueva = await leerOpcionesVentas(tx, contexto.empresaId);
      const foto = (o: OpcionesVentas) => ({
        topeDescuento: `${o.topeDescuento} %`,
        diasAvisoSolicitud: `${String(o.diasAvisoSolicitud)} días`,
        diasAvisoProforma: `${String(o.diasAvisoProforma)} días`,
      });
      const [anterior, nuevo] = diferencias(foto(actual), foto(nueva));
      if (Object.keys(nuevo).length > 0) {
        await tx.auditoria.create({
          data: {
            ...contexto,
            entidad: 'empresa',
            entidadId: contexto.empresaId,
            accion: 'configurar_ventas',
            valorAnterior: anterior,
            valorNuevo: nuevo,
          },
          select: { id: true },
        });
      }
      return nueva;
    });
  }

  /** Cambia los datos editables. En la auditoría quedan solo los campos que cambiaron. */
  async editar(sesion: SesionValidada, cambio: CambioEmpresa): Promise<DatosEmpresa> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.leer(tx, contexto.empresaId, true);
      const campos = (Object.keys(cambio) as (keyof CambioEmpresa)[]).filter(
        (campo) => actual[campo] !== cambio[campo],
      );
      if (campos.length === 0) return aDatos(actual);

      const nuevo = await tx.empresa.update({
        where: { id: contexto.empresaId },
        data: cambio,
        select: CAMPOS,
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'empresa',
          entidadId: contexto.empresaId,
          accion: 'editar_empresa',
          valorAnterior: Object.fromEntries(campos.map((c) => [c, actual[c]])),
          valorNuevo: Object.fromEntries(campos.map((c) => [c, cambio[c]])),
        },
        select: { id: true },
      });
      return aDatos(nuevo);
    });
  }

  /**
   * Sube o reemplaza el logo. Primero guarda el archivo nuevo; si falla la base
   * de datos, lo borra. El anterior se borra solo cuando el cambio quedó guardado.
   */
  async subirLogo(
    sesion: SesionValidada,
    subido: ArchivoSubido | undefined,
  ): Promise<DatosEmpresa> {
    const contexto = contextoEmpresa(sesion);
    if (!subido || subido.size === 0) {
      throw new BadRequestException('Elige un archivo para el logo');
    }
    const datos = new Uint8Array(subido.buffer);
    if (datos.byteLength > LOGO_TAMANO_MAXIMO) {
      throw new PayloadTooLargeException('El logo debe pesar como máximo 1 MB');
    }
    const tipo = detectarTipoImagen(datos);
    if (!tipo) throw new BadRequestException('El logo debe ser PNG, JPG o WebP');

    const ruta = `${contexto.empresaId}/${randomUUID()}.${tipo.extension}`;
    await this.almacen.subir(ruta, { datos, tipo: tipo.tipo });
    let anterior: string | null;
    let resultado: DatosEmpresa;
    try {
      [anterior, resultado] = await this.cambiarRutaLogo(sesion, ruta);
    } catch (error) {
      await this.borrarSinFallar(ruta);
      throw error;
    }
    if (anterior) await this.borrarSinFallar(anterior);
    return resultado;
  }

  async quitarLogo(sesion: SesionValidada): Promise<DatosEmpresa> {
    const [anterior, resultado] = await this.cambiarRutaLogo(sesion, null);
    if (anterior) await this.borrarSinFallar(anterior);
    return resultado;
  }

  async descargarLogo(sesion: SesionValidada): Promise<Archivo> {
    const contexto = contextoEmpresa(sesion);
    const { logoRuta } = await this.bd.enEmpresa(contexto, (tx) =>
      this.leer(tx, contexto.empresaId),
    );
    const archivo = logoRuta ? await this.almacen.descargar(logoRuta) : null;
    if (!archivo) throw new NotFoundException('Esta empresa no tiene logo');
    return archivo;
  }

  /** Guarda la ruta nueva del logo (o ninguna) y devuelve la anterior. */
  private async cambiarRutaLogo(
    sesion: SesionValidada,
    ruta: string | null,
  ): Promise<[string | null, DatosEmpresa]> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      const actual = await this.leer(tx, contexto.empresaId, true);
      if (actual.logoRuta === ruta) return [null, aDatos(actual)];
      const nuevo = await tx.empresa.update({
        where: { id: contexto.empresaId },
        data: { logoRuta: ruta },
        select: CAMPOS,
      });
      await tx.auditoria.create({
        data: {
          ...contexto,
          entidad: 'empresa',
          entidadId: contexto.empresaId,
          accion: 'cambiar_logo',
          valorAnterior: { logo: actual.logoRuta },
          valorNuevo: { logo: ruta },
        },
        select: { id: true },
      });
      return [actual.logoRuta, aDatos(nuevo)];
    });
  }

  /** Lee la empresa; con `bloquear`, la fila queda reservada hasta el fin de la transacción. */
  private async leer(tx: Transaccion, empresaId: string, bloquear = false): Promise<FilaEmpresa> {
    if (bloquear) {
      await tx.$queryRaw`SELECT 1 FROM lotiva.empresas WHERE id = ${empresaId}::uuid FOR UPDATE`;
    }
    const fila = await tx.empresa.findUnique({ where: { id: empresaId }, select: CAMPOS });
    if (!fila) throw new NotFoundException('No se encontró la empresa');
    return fila;
  }

  /** Un archivo que no se pudo borrar solo ocupa espacio: se anota y se sigue. */
  private async borrarSinFallar(ruta: string): Promise<void> {
    try {
      await this.almacen.eliminar(ruta);
    } catch (error) {
      this.registro.warn(`No se pudo borrar el archivo ${ruta}: ${String(error)}`);
    }
  }
}
