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

// Paso 4, plan aprobado: rol nuevo "Almacén"; almacenes solo el Administrador; proveedores
// los edita el Encargado y los ven quienes reciben compras.
describe('permisos de almacenes y proveedores (paso 4, plan aprobado)', () => {
  it.each([
    ['administrador', true, true, true],
    ['encargado', false, true, true],
    ['almacen', false, true, false],
    ['vendedor', false, false, false],
    ['solo_lectura', false, true, false],
  ] as const)(
    '%s: editar almacenes %s, ver proveedores %s, editar proveedores %s',
    (codigo, almacenes, verProveedores, editarProveedores) => {
      const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
      expect(permisos.includes('almacenes.editar')).toBe(almacenes);
      expect(permisos.includes('proveedores.ver')).toBe(verProveedores);
      expect(permisos.includes('proveedores.editar')).toBe(editarProveedores);
    },
  );

  it('el rol Almacén ve la empresa y los productos, pero no clientes ni proformas', () => {
    expect(ROLES_BASE.almacen.nombre).toBe('Almacén');
    const permisos: readonly string[] = ROLES_BASE.almacen.permisos;
    expect(permisos).toContain('empresa.ver');
    expect(permisos).toContain('productos.ver');
    expect(permisos).not.toContain('clientes.ver');
    expect(permisos).not.toContain('proformas.ver');
  });
});

describe('ETIQUETAS_PERMISOS', () => {
  it('cada permiso tiene un nombre en español para la pantalla', () => {
    expect(Object.keys(ETIQUETAS_PERMISOS).sort()).toEqual([...PERMISOS].sort());
  });
});

// Paso 4, plan aprobado: las órdenes de compra las crean, emiten y anulan el
// Administrador y el Encargado. Llevan costos: los demás roles no las ven.
describe('permisos de órdenes de compra (paso 4, plan aprobado)', () => {
  it.each([
    ['administrador', true],
    ['encargado', true],
    ['almacen', false],
    ['vendedor', false],
    ['solo_lectura', false],
  ] as const)('%s: ver, crear y anular órdenes de compra %s', (codigo, puede) => {
    const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
    expect(permisos.includes('ordenes_compra.ver')).toBe(puede);
    expect(permisos.includes('ordenes_compra.editar')).toBe(puede);
    expect(permisos.includes('ordenes_compra.anular')).toBe(puede);
  });
});

// Paso 4, tabla aprobada: todos ven el stock; solo Administrador y Encargado ven
// costos y anulan; Almacén recibe, ajusta, transfiere y fracciona.
describe('permisos de inventario (paso 4, tabla aprobada)', () => {
  it.each([
    ['administrador', true, true, true, true],
    ['encargado', true, true, true, true],
    ['almacen', true, false, true, false],
    ['vendedor', true, false, false, false],
    ['solo_lectura', true, false, false, false],
  ] as const)(
    '%s: ver stock %s, ver costos %s, mover stock %s, anular %s',
    (codigo, ver, costos, mover, anular) => {
      const permisos: readonly string[] = ROLES_BASE[codigo].permisos;
      expect(permisos.includes('inventario.ver')).toBe(ver);
      expect(permisos.includes('inventario.costos')).toBe(costos);
      expect(permisos.includes('inventario.mover')).toBe(mover);
      expect(permisos.includes('inventario.anular')).toBe(anular);
    },
  );
});
