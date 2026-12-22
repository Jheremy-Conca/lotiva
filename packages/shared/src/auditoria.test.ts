import { describe, expect, it } from 'vitest';
import { filtroAuditoriaSchema, inicioDelDiaEnLima } from './auditoria.js';

describe('filtro de auditoría', () => {
  it('empieza en la página 1 y trata los campos vacíos como no enviados', () => {
    expect(filtroAuditoriaSchema.parse({})).toEqual({ pagina: 1 });
    expect(filtroAuditoriaSchema.parse({ desde: '', hasta: '', usuarioId: '', tipo: '' })).toEqual({
      pagina: 1,
    });
  });

  it('acepta fechas, usuario y tipo válidos', () => {
    expect(
      filtroAuditoriaSchema.parse({
        desde: '2026-03-01',
        hasta: '2026-03-09',
        usuarioId: '00000000-0000-4000-8000-000000000001',
        tipo: 'cambiar_rol',
        pagina: '2',
      }),
    ).toEqual({
      desde: '2026-03-01',
      hasta: '2026-03-09',
      usuarioId: '00000000-0000-4000-8000-000000000001',
      tipo: 'cambiar_rol',
      pagina: 2,
    });
  });

  it('rechaza una fecha que no existe y un tipo desconocido', () => {
    expect(filtroAuditoriaSchema.safeParse({ desde: '2026-02-30' }).success).toBe(false);
    expect(filtroAuditoriaSchema.safeParse({ tipo: 'borrar' }).success).toBe(false);
  });

  it('rechaza un rango con la fecha inicial después de la final', () => {
    const resultado = filtroAuditoriaSchema.safeParse({ desde: '2026-03-10', hasta: '2026-03-09' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe(
      'La fecha inicial no puede ser posterior a la final',
    );
  });
});

describe('días en hora de Lima', () => {
  it('un día de Lima empieza a las 05:00 UTC (Lima está 5 horas detrás)', () => {
    expect(inicioDelDiaEnLima('2026-03-09').toISOString()).toBe('2026-03-09T05:00:00.000Z');
  });
});
