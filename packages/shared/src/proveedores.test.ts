import { describe, expect, it } from 'vitest';
import { datosProveedorSchema } from './proveedores.js';

// Números ficticios.
describe('datosProveedorSchema', () => {
  const base = { tipoDocumento: 'ruc', numeroDocumento: '20600000005', nombre: 'Proveedor Demo' };

  it('acepta un RUC válido y deja vacíos los datos opcionales', () => {
    expect(datosProveedorSchema.parse({ ...base, telefono: ' ', correo: '' })).toEqual({
      ...base,
      direccion: null,
      contacto: null,
      telefono: null,
      correo: null,
      notas: null,
    });
  });

  it('revisa el RUC', () => {
    const error = datosProveedorSchema.safeParse({ ...base, numeroDocumento: '20600000006' });
    expect(error.error?.issues[0]?.message).toBe('RUC no válido: revisa los dígitos');
  });

  it('un proveedor del extranjero lleva su identificación tal cual, en mayúsculas', () => {
    expect(
      datosProveedorSchema.parse({
        ...base,
        tipoDocumento: 'extranjero',
        numeroDocumento: ' us-12 ab ',
      }).numeroDocumento,
    ).toBe('US-12 AB');
    expect(
      datosProveedorSchema.safeParse({ ...base, tipoDocumento: 'extranjero', numeroDocumento: 'x' })
        .success,
    ).toBe(false);
  });

  it('revisa correo y teléfono', () => {
    expect(datosProveedorSchema.safeParse({ ...base, correo: 'no-es-correo' }).success).toBe(false);
    expect(datosProveedorSchema.safeParse({ ...base, telefono: 'abc' }).success).toBe(false);
    expect(datosProveedorSchema.safeParse({ ...base, telefono: '+51 999 000 111' }).success).toBe(
      true,
    );
  });
});

describe('errores juntos', () => {
  it('avisa del documento aunque también falte la razón social', () => {
    const resultado = datosProveedorSchema.safeParse({
      tipoDocumento: 'ruc',
      numeroDocumento: '20600000006',
      nombre: '',
    });
    expect(resultado.error?.issues.map((i) => i.path.join('.')).sort()).toEqual([
      'nombre',
      'numeroDocumento',
    ]);
  });
});
