import { describe, expect, it } from 'vitest';
import { datosClienteSchema, dniValido, filtroClientesSchema, rucValido } from './clientes.js';

// Números ficticios: cumplen el formato, no corresponden a datos reales usados en el sistema.
describe('rucValido', () => {
  it('acepta RUC con dígito verificador correcto', () => {
    for (const ruc of ['20600000005', '20600000013', '10123456781', '20123456786']) {
      expect(rucValido(ruc), ruc).toBe(true);
    }
  });

  it('el verificador 10 se escribe 0 y el 11 se escribe 1', () => {
    expect(rucValido('20999999990')).toBe(true);
    expect(rucValido('20000000001')).toBe(true);
  });

  it('rechaza un dígito verificador equivocado', () => {
    expect(rucValido('20600000006')).toBe(false);
    expect(rucValido('20123456787')).toBe(false);
  });

  it('rechaza largo, letras o prefijo no válidos', () => {
    expect(rucValido('2060000000')).toBe(false);
    expect(rucValido('206000000051')).toBe(false);
    expect(rucValido('2060000000A')).toBe(false);
    expect(rucValido('30600000005')).toBe(false);
  });
});

describe('dniValido', () => {
  it('acepta 8 dígitos y nada más', () => {
    expect(dniValido('01234567')).toBe(true);
    expect(dniValido('1234567')).toBe(false);
    expect(dniValido('123456789')).toBe(false);
    expect(dniValido('1234567A')).toBe(false);
  });
});

describe('datosClienteSchema', () => {
  const base = { tipoDocumento: 'ruc', numeroDocumento: '20600000005', nombre: 'Cliente Demo' };

  it('limpia espacios y guarda vacíos como null', () => {
    expect(
      datosClienteSchema.parse({
        ...base,
        numeroDocumento: ' 20600000005 ',
        nombre: '  Cliente Demo  ',
        direccion: '  ',
        vendedorId: '',
        notas: '',
        contactos: [{ nombre: ' Ana ', telefono: '', correo: '' }],
      }),
    ).toEqual({
      tipoDocumento: 'ruc',
      numeroDocumento: '20600000005',
      nombre: 'Cliente Demo',
      direccion: null,
      vendedorId: null,
      notas: null,
      contactos: [{ nombre: 'Ana', telefono: null, correo: null }],
    });
  });

  it('marca el campo del documento cuando no es válido', () => {
    const errores = (datos: object) =>
      datosClienteSchema
        .safeParse({ ...base, ...datos })
        .error?.issues.map((i) => [i.path.join('.'), i.message]);
    expect(errores({ numeroDocumento: '2060000000' })).toEqual([
      ['numeroDocumento', 'El RUC tiene 11 dígitos'],
    ]);
    expect(errores({ numeroDocumento: '20600000006' })).toEqual([
      ['numeroDocumento', 'RUC no válido: revisa los dígitos'],
    ]);
    expect(errores({ tipoDocumento: 'dni', numeroDocumento: '20600000005' })).toEqual([
      ['numeroDocumento', 'El DNI tiene 8 dígitos'],
    ]);
  });

  it('valida teléfono y correo de los contactos', () => {
    const resultado = datosClienteSchema.safeParse({
      ...base,
      contactos: [{ nombre: 'Ana', telefono: 'llamar', correo: 'ana@' }],
    });
    expect(resultado.error?.issues.map((i) => i.path.join('.'))).toEqual([
      'contactos.0.telefono',
      'contactos.0.correo',
    ]);
    expect(
      datosClienteSchema.safeParse({
        ...base,
        contactos: [{ nombre: 'Ana', telefono: '+51 987 654 321', correo: 'ana@demo.test' }],
      }).success,
    ).toBe(true);
  });

  it('no acepta más de 20 contactos', () => {
    const contactos = Array.from({ length: 21 }, (_, i) => ({ nombre: `C${String(i)}` }));
    expect(datosClienteSchema.safeParse({ ...base, contactos }).success).toBe(false);
  });
});

describe('filtroClientesSchema', () => {
  it('por defecto muestra los activos de la página 1', () => {
    expect(filtroClientesSchema.parse({ busqueda: '', vendedorId: '', estado: '' })).toEqual({
      estado: 'activos',
      pagina: 1,
    });
  });
});
