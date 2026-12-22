import { describe, expect, it } from 'vitest';
import { cambioPermisosSchema, filtroUsuariosSchema } from './usuarios.js';

describe('cambio de permisos', () => {
  it('quita repetidos y los ordena como la lista oficial', () => {
    expect(
      cambioPermisosSchema.parse({ permisos: ['usuarios.ver', 'empresa.ver', 'usuarios.ver'] }),
    ).toEqual({ permisos: ['empresa.ver', 'usuarios.ver'] });
  });

  it('rechaza un permiso que no existe', () => {
    expect(cambioPermisosSchema.safeParse({ permisos: ['todo.borrar'] }).success).toBe(false);
  });
});

describe('filtro de usuarios', () => {
  it('empieza en la página 1', () => {
    expect(filtroUsuariosSchema.parse({})).toEqual({ pagina: 1 });
  });

  it('rechaza una página menor que 1', () => {
    expect(filtroUsuariosSchema.safeParse({ pagina: '0' }).success).toBe(false);
  });
});
