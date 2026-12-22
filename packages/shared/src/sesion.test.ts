import { describe, expect, it } from 'vitest';
import { contrasenaSchema, correoSchema, invitacionSchema } from './sesion.js';

describe('contraseña', () => {
  it('acepta 10 o más caracteres con letras y números', () => {
    expect(contrasenaSchema.safeParse('clave12345').success).toBe(true);
    expect(contrasenaSchema.safeParse('ñandú2026xy').success).toBe(true);
  });

  it.each([
    ['menos de 10 caracteres', 'clave1234'],
    ['sin números', 'soloLetrasAqui'],
    ['sin letras', '1234567890'],
  ])('rechaza una contraseña %s', (_motivo, valor) => {
    expect(contrasenaSchema.safeParse(valor).success).toBe(false);
  });
});

describe('correo', () => {
  it('se guarda en minúsculas y sin espacios', () => {
    expect(correoSchema.parse('  Ana@Ejemplo.TEST ')).toBe('ana@ejemplo.test');
  });

  it('rechaza un correo mal escrito', () => {
    expect(correoSchema.safeParse('ana@').success).toBe(false);
  });
});

describe('invitación', () => {
  it('no acepta una empresa enviada por el navegador', () => {
    const datos = invitacionSchema.parse({
      correo: 'ana@ejemplo.test',
      nombre: 'Ana',
      rolCodigo: 'vendedor',
      empresaId: '00000000-0000-4000-8000-00000000000b',
    });
    expect(datos).not.toHaveProperty('empresaId');
  });
});
