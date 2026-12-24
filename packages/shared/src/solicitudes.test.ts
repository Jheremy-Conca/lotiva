import { describe, expect, it } from 'vitest';
import { diaEnLima, sumarDias } from './proformas.js';
import {
  datosSolicitudSchema,
  mensajeProforma,
  seguimientoSolicitudSchema,
  urgencia,
} from './solicitudes.js';

const ID = '00000000-0000-4000-8000-000000000001';

describe('urgencia de la próxima acción', () => {
  it('antes de hoy está atrasada; hoy es hoy; después, próxima', () => {
    expect(urgencia('2026-12-20', '2026-12-24')).toBe('atrasada');
    expect(urgencia('2026-12-24', '2026-12-24')).toBe('hoy');
    expect(urgencia('2027-01-02', '2026-12-24')).toBe('proxima');
  });
});

describe('datos de una solicitud', () => {
  it('bastan cliente y mensaje', () => {
    const datos = datosSolicitudSchema.parse({
      clienteId: ID,
      mensaje: ' 20 kg de base ',
      proximaAccion: '',
      proximaFecha: '',
      idSolicitud: ID,
    });
    expect(datos).toEqual({ clienteId: ID, mensaje: '20 kg de base', idSolicitud: ID });
  });

  it('el seguimiento exige acción y una fecha de hoy en adelante', () => {
    const hoy = diaEnLima(new Date());
    expect(seguimientoSolicitudSchema.safeParse({ proximaAccion: 'Llamar' }).success).toBe(false);
    expect(
      seguimientoSolicitudSchema.safeParse({
        proximaAccion: 'Llamar',
        proximaFecha: sumarDias(hoy, -1),
      }).success,
    ).toBe(false);
    expect(
      seguimientoSolicitudSchema.safeParse({ proximaAccion: 'Llamar', proximaFecha: hoy }).success,
    ).toBe(true);
    expect(
      seguimientoSolicitudSchema.safeParse({
        proximaAccion: 'Llamar',
        proximaFecha: '2026-02-30',
      }).success,
    ).toBe(false);
  });
});

describe('mensaje para WhatsApp', () => {
  it('lleva número, total con moneda, vigencia y firma', () => {
    const texto = mensajeProforma(
      {
        numero: 'PF01-00000027',
        moneda: 'USD',
        total: '1416.00',
        fechaVencimiento: '2026-12-31',
        cliente: {
          id: ID,
          nombre: 'Cliente Ficticio S.A.C.',
          tipoDocumento: 'ruc',
          numeroDocumento: '20999999991',
          direccion: null,
        },
        lineas: [{}, {}],
      },
      'Vito Prueba',
      'Empresa Ficticia',
    );
    expect(texto).toBe(
      [
        'Hola, Cliente Ficticio S.A.C.',
        'Le envío la proforma PF01-00000027 de Empresa Ficticia: 2 productos, total US$ 1,416.00 (IGV incluido).',
        'Vigente hasta el 31/12/2026.',
        '¿Le confirmo el pedido?',
        'Vito Prueba',
      ].join('\n'),
    );
  });
});
