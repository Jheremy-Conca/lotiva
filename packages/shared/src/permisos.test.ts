import { describe, expect, it } from 'vitest';
import {
  ETIQUETAS_PERMISOS,
  PERMISOS,
  PERMISOS_SOLO_ADMINISTRADOR,
  ROLES_BASE,
  esPermiso,
} from './permisos.js';

describe('permisos', () => {
  it('no tiene permisos repetidos', () => {
    expect(new Set(PERMISOS).size).toBe(PERMISOS.length);
  });

  it('el Administrador tiene todos los permisos', () => {
    expect([...ROLES_BASE.administrador.permisos].sort()).toEqual([...PERMISOS].sort());
  });

  it('solo el Administrador puede ver la auditoría', () => {
    const conAuditoria = Object.entries(ROLES_BASE)
      .filter(([, rol]) => rol.permisos.includes('auditoria.ver'))
      .map(([codigo]) => codigo);
    expect(conAuditoria).toEqual(['administrador']);
    expect(PERMISOS_SOLO_ADMINISTRADOR).toEqual(['auditoria.ver']);
  });

  it('reconoce permisos válidos e inválidos', () => {
    expect(esPermiso('usuarios.ver')).toBe(true);
    expect(esPermiso('usuarios.borrar')).toBe(false);
  });
});

describe('permisos de clientes (paso 2, tabla aprobada)', () => {
  it.each([
    ['encargado', true, true],
    ['vendedor', true, true],
    ['solo_lectura', true, false],
  ] as const)('%s: ver %s, crear y editar %s', (codigo, ver, editar) => {
    const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
    expect(permisos.includes('clientes.ver')).toBe(ver);
    expect(permisos.includes('clientes.editar')).toBe(editar);
  });
});

describe('permisos de productos (paso 2, tabla aprobada)', () => {
  it.each([
    ['encargado', true, true],
    ['vendedor', true, false],
    ['solo_lectura', true, false],
  ] as const)('%s: ver %s, crear y editar %s', (codigo, ver, editar) => {
    const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
    expect(permisos.includes('productos.ver')).toBe(ver);
    expect(permisos.includes('productos.editar')).toBe(editar);
  });
});

describe('permiso de importar desde Excel (paso 2, tabla aprobada)', () => {
  it.each([
    ['administrador', true],
    ['encargado', true],
    ['vendedor', false],
    ['solo_lectura', false],
  ] as const)('%s: importar %s', (codigo, importar) => {
    const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
    expect(permisos.includes('importaciones.usar')).toBe(importar);
  });
});

// Sin aprobación previa: el vendedor emite sus propias proformas (cambio aprobado tras el paso 3).
describe('permisos de proformas (paso 3, plan aprobado)', () => {
  it.each([
    ['administrador', true, true, true, true],
    ['encargado', true, true, true, true],
    ['vendedor', true, true, false, false],
    ['solo_lectura', true, false, false, false],
  ] as const)(
    '%s: ver %s, crear y emitir %s, editar de otros %s, anular %s',
    (codigo, ver, crear, editar, anular) => {
      const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
      expect(permisos.includes('proformas.ver')).toBe(ver);
      expect(permisos.includes('proformas.crear')).toBe(crear);
      expect(permisos.includes('proformas.editar')).toBe(editar);
      expect(permisos.includes('proformas.anular')).toBe(anular);
    },
  );

  it('ya no existe el permiso de aprobar proformas', () => {
    expect((PERMISOS as readonly string[]).includes('proformas.aprobar')).toBe(false);
  });
});

describe('ETIQUETAS_PERMISOS', () => {
  it('cada permiso tiene un nombre en español para la pantalla', () => {
    expect(Object.keys(ETIQUETAS_PERMISOS).sort()).toEqual([...PERMISOS].sort());
  });
});
