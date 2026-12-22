import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NOMBRE_SISTEMA, respuestaSaludSchema } from '@lotiva/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SaludModule } from './salud.module.js';

describe('GET /salud', () => {
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [SaludModule] }).compile();
    app = modulo.createNestApplication();
    await app.listen(0);
    url = await app.getUrl();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde 200 con el nombre del sistema', async () => {
    const respuesta = await fetch(`${url}/salud`);
    expect(respuesta.status).toBe(200);
    const cuerpo = respuestaSaludSchema.parse(await respuesta.json());
    expect(cuerpo).toEqual({ estado: 'ok', sistema: NOMBRE_SISTEMA });
  });
});
