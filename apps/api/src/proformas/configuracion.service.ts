import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  CONFIGURACION_PROFORMAS_INICIAL,
  normalizarCantidad,
  numeroProforma,
  type CambioConfiguracionProformas,
  type ConfiguracionProformas,
} from '@lotiva/shared';
import { contextoEmpresa, type SesionValidada } from '../auth/sesion.js';
import { BaseDatosService, type Transaccion } from '../base-datos/base-datos.service.js';
import { diferencias } from '../comun/diferencias.js';

/** Serie de la numeración: cada serie de proformas lleva su propio correlativo. */
export const tipoNumeracion = (serie: string) => `proforma:${serie}` as const;

/** Cómo queda la configuración en la auditoría, en textos. */
function fotoAuditoria(configuracion: ConfiguracionProformas) {
  return {
    serie: configuracion.serie,
    siguienteNumero: String(configuracion.siguienteNumero),
    tasaIgv: `${configuracion.tasaIgv} %`,
    diasVigencia: String(configuracion.diasVigencia),
    condicionesPago: configuracion.condicionesPago.join('; '),
    textoEncabezado: configuracion.textoEncabezado,
    textoPie: configuracion.textoPie,
  };
}

@Injectable()
export class ConfiguracionProformasService {
  constructor(@Inject(BaseDatosService) private readonly bd: BaseDatosService) {}

  async ver(sesion: SesionValidada): Promise<ConfiguracionProformas> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, (tx) => this.leer(tx, contexto.empresaId));
  }

  /** Guarda la configuración. En la auditoría quedan solo los campos que cambiaron. */
  async editar(
    sesion: SesionValidada,
    cambio: CambioConfiguracionProformas,
  ): Promise<ConfiguracionProformas> {
    const contexto = contextoEmpresa(sesion);
    return this.bd.enEmpresa(contexto, async (tx) => {
      // Se bloquea la empresa para que dos cambios a la vez no se pisen.
      await tx.$queryRaw`SELECT 1 FROM lotiva.empresas WHERE id = ${contexto.empresaId}::uuid FOR UPDATE`;
      const actual = await this.leer(tx, contexto.empresaId);
      // Se bloquea el correlativo de la serie para que nadie cree una proforma a la vez.
      await tx.$queryRaw`SELECT 1 FROM lotiva.numeraciones
        WHERE empresa_id = ${contexto.empresaId}::uuid AND tipo = ${tipoNumeracion(cambio.serie)}
        FOR UPDATE`;
      const ultima = await tx.proforma.aggregate({
        where: { empresaId: contexto.empresaId, serie: cambio.serie },
        _max: { correlativo: true },
      });
      const usado = ultima._max.correlativo;
      if (usado !== null && cambio.siguienteNumero <= usado) {
        throw new BadRequestException(
          `La ${numeroProforma(cambio.serie, usado)} ya existe: el siguiente número debe ser mayor que ${String(usado)}`,
        );
      }
      const datos = {
        serie: cambio.serie,
        tasaIgv: cambio.tasaIgv,
        diasVigencia: cambio.diasVigencia,
        condicionesPago: cambio.condicionesPago,
        textoEncabezado: cambio.textoEncabezado,
        textoPie: cambio.textoPie,
      };
      await tx.configuracionProformas.upsert({
        where: { empresaId: contexto.empresaId },
        create: { empresaId: contexto.empresaId, ...datos },
        update: datos,
        select: { empresaId: true },
      });
      await tx.$executeRaw`
        INSERT INTO lotiva.numeraciones (empresa_id, tipo, siguiente)
        VALUES (${contexto.empresaId}::uuid, ${tipoNumeracion(cambio.serie)}, ${cambio.siguienteNumero})
        ON CONFLICT (empresa_id, tipo) DO UPDATE SET siguiente = EXCLUDED.siguiente`;
      const nueva = await this.leer(tx, contexto.empresaId);

      const [anterior, nuevo] = diferencias(fotoAuditoria(actual), fotoAuditoria(nueva));
      if (Object.keys(nuevo).length > 0) {
        await tx.auditoria.create({
          data: {
            ...contexto,
            entidad: 'empresa',
            entidadId: contexto.empresaId,
            accion: 'configurar_proformas',
            valorAnterior: anterior,
            valorNuevo: nuevo,
          },
          select: { id: true },
        });
      }
      return nueva;
    });
  }

  async leer(tx: Transaccion, empresaId: string): Promise<ConfiguracionProformas> {
    const fila = await tx.configuracionProformas.findUnique({
      where: { empresaId },
      select: {
        serie: true,
        tasaIgv: true,
        diasVigencia: true,
        condicionesPago: true,
        textoEncabezado: true,
        textoPie: true,
      },
    });
    const serie = fila?.serie ?? CONFIGURACION_PROFORMAS_INICIAL.serie;
    const numeracion = await tx.numeracion.findUnique({
      where: { empresaId_tipo: { empresaId, tipo: tipoNumeracion(serie) } },
      select: { siguiente: true },
    });
    return {
      serie,
      siguienteNumero: numeracion?.siguiente ?? CONFIGURACION_PROFORMAS_INICIAL.siguienteNumero,
      tasaIgv: fila
        ? normalizarCantidad(fila.tasaIgv.toFixed())
        : CONFIGURACION_PROFORMAS_INICIAL.tasaIgv,
      diasVigencia: fila?.diasVigencia ?? CONFIGURACION_PROFORMAS_INICIAL.diasVigencia,
      condicionesPago: fila?.condicionesPago ?? [
        ...CONFIGURACION_PROFORMAS_INICIAL.condicionesPago,
      ],
      textoEncabezado: fila?.textoEncabezado ?? null,
      textoPie: fila?.textoPie ?? null,
    };
  }
}
