import { describe, expect, it } from 'vitest';
import { describirCambio } from './describir.js';

const ROLES = new Map([
  ['vendedor', 'Vendedor'],
  ['encargado', 'Encargado de área'],
]);

describe('detalle de la auditoría en frases', () => {
  it('cambio de rol', () => {
    expect(
      describirCambio('cambiar_rol', { rol: 'vendedor' }, { rol: 'encargado' }, ROLES),
    ).toEqual(['Rol: Vendedor → Encargado de área']);
  });

  it('desactivar y reactivar', () => {
    expect(describirCambio('desactivar', { activa: true }, { activa: false }, ROLES)).toEqual([
      'Estado: Activa → Desactivada',
    ]);
    expect(describirCambio('reactivar', { activa: false }, { activa: true }, ROLES)).toEqual([
      'Estado: Desactivada → Activa',
    ]);
  });

  it('cambio de permisos: dice cuáles se agregaron y cuáles se quitaron', () => {
    expect(
      describirCambio(
        'cambiar_permisos',
        { permisos: ['empresa.ver', 'usuarios.ver'] },
        { permisos: ['empresa.ver', 'roles.ver', 'usuarios.invitar'] },
        ROLES,
      ),
    ).toEqual([
      'Permisos agregados: Invitar usuarios, Ver roles y permisos',
      'Permisos quitados: Ver usuarios',
    ]);
  });

  it('invitación', () => {
    expect(
      describirCambio(
        'invitar',
        null,
        { correo: 'ana@ejemplo.test', rol: 'vendedor', activa: true },
        ROLES,
      ),
    ).toEqual(['Invitación a ana@ejemplo.test con el rol Vendedor']);
  });

  it('si el rol ya no existe, muestra su código', () => {
    expect(describirCambio('cambiar_rol', { rol: 'antiguo' }, { rol: 'vendedor' }, ROLES)).toEqual([
      'Rol: antiguo → Vendedor',
    ]);
  });

  it('si los datos no tienen la forma esperada, no inventa nada', () => {
    expect(describirCambio('cambiar_rol', 'raro', 5, ROLES)).toEqual([]);
    expect(describirCambio('otro_tipo', {}, {}, ROLES)).toEqual([]);
  });
});
