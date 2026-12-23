import { describe, expect, it } from 'vitest';
import {
  contrasenaSchema,
  correoSchema,
  inicioSesionSchema,
  invitacionSchema,
  nuevaContrasenaSchema,
} from './sesion.js';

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

describe('contraseña nueva', () => {
  it('acepta dos contraseñas iguales que cumplen las reglas', () => {
    expect(
      nuevaContrasenaSchema.safeParse({ contrasena: 'clave12345', repetir: 'clave12345' }).success,
    ).toBe(true);
  });

  it('avisa en "repetir" si no coinciden', () => {
    const resultado = nuevaContrasenaSchema.safeParse({
      contrasena: 'clave12345',
      repetir: 'clave12346',
    });
    expect(resultado.error?.issues).toEqual([
      expect.objectContaining({ path: ['repetir'], message: 'Las contraseñas no coinciden' }),
    ]);
  });
});

describe('inicio de sesión', () => {
  it('pide la contraseña', () => {
    const resultado = inicioSesionSchema.safeParse({ correo: 'ana@ejemplo.test', contrasena: '' });
    expect(resultado.error?.issues[0]?.message).toBe('Escribe tu contraseña');
  });
});
