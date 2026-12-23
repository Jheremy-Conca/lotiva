import { Inject, Injectable } from '@nestjs/common';
import {
  CONFIGURACION_PROFORMAS_INICIAL,
  normalizarCantidad,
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
      const datos = {
        serie: cambio.serie,
        tasaIgv: cambio.tasaIgv,
        diasVigencia: cambio.diasVigencia,
        condicionesPago: cambio.condicionesPago,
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

  private async leer(tx: Transaccion, empresaId: string): Promise<ConfiguracionProformas> {
    const fila = await tx.configuracionProformas.findUnique({
      where: { empresaId },
      select: { serie: true, tasaIgv: true, diasVigencia: true, condicionesPago: true },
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
    };
  }
}
