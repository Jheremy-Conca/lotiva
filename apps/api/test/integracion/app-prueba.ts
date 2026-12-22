// API completa para pruebas por HTTP, con PostgreSQL real.
// Los tokens se firman con una clave generada en cada ejecución; el envío de
// correos de Supabase se reemplaza por uno falso que solo anota lo que se le pide.
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLES_BASE, type CodigoRolBase } from '@lotiva/shared';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type CryptoKey } from 'jose';
import { AppModule } from '../../src/app.module.js';
import { AlmacenArchivos, type Archivo } from '../../src/archivos/almacen-archivos.js';
import { ProveedorAuth, type ResultadoInvitacion } from '../../src/auth/proveedor-auth.js';
import { VerificadorToken } from '../../src/auth/verificador-token.js';
import { BaseDatosService } from '../../src/base-datos/base-datos.service.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';
import { urlApiPruebas } from './entorno.js';

export const EMISOR = 'http://supabase.prueba/auth/v1';

export class ProveedorAuthFalso extends ProveedorAuth {
  invitados: string[] = [];
  eliminados: string[] = [];
  respuesta: (() => ResultadoInvitacion) | null = null;

  invitar(correo: string): Promise<ResultadoInvitacion> {
    this.invitados.push(correo);
    return Promise.resolve(this.respuesta?.() ?? { usuarioId: randomUUID() });
  }

  eliminar(usuarioId: string): Promise<void> {
    this.eliminados.push(usuarioId);
    return Promise.resolve();
  }
}

/** Almacén de archivos en memoria, en lugar de Supabase Storage. */
export class AlmacenFalso extends AlmacenArchivos {
  archivos = new Map<string, Archivo>();

  subir(ruta: string, archivo: Archivo): Promise<void> {
    this.archivos.set(ruta, archivo);
    return Promise.resolve();
  }

  descargar(ruta: string): Promise<Archivo | null> {
    return Promise.resolve(this.archivos.get(ruta) ?? null);
  }

  eliminar(ruta: string): Promise<void> {
    this.archivos.delete(ruta);
    return Promise.resolve();
  }
}

export interface OpcionesToken {
  clave?: CryptoKey;
  emisor?: string;
  vence?: string;
}

export interface OpcionesPedido {
  usuario?: string;
  token?: string;
  metodo?: string;
  cuerpo?: unknown;
  /** Para subir archivos (multipart/form-data). */
  formulario?: FormData;
}

export interface RespuestaPrueba {
  estado: number;
  /** JSON ya leído; si la respuesta no es JSON, sus bytes. */
  cuerpo: unknown;
  tipo: string | null;
}

export interface AppPrueba {
  app: INestApplication;
  proveedor: ProveedorAuthFalso;
  almacen: AlmacenFalso;
  firmar(usuarioId: string, opciones?: OpcionesToken): Promise<string>;
  pedir(ruta: string, opciones?: OpcionesPedido): Promise<RespuestaPrueba>;
  cerrar(): Promise<void>;
}

export async function iniciarAppPrueba(): Promise<AppPrueba> {
  const claves = await generateKeyPair('ES256');
  const jwks = createLocalJWKSet({
    keys: [{ ...(await exportJWK(claves.publicKey)), alg: 'ES256' }],
  });
  const proveedor = new ProveedorAuthFalso();
  const almacen = new AlmacenFalso();

  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(BaseDatosService)
    .useValue(new BaseDatosService(urlApiPruebas))
    .overrideProvider(VerificadorToken)
    .useValue(new VerificadorToken(jwks, EMISOR))
    .overrideProvider(ProveedorAuth)
    .useValue(proveedor)
    .overrideProvider(AlmacenArchivos)
    .useValue(almacen)
    .compile();
  const app = modulo.createNestApplication();
  await app.listen(0);
  const url = (await app.getUrl()).replace('[::1]', 'localhost');

  const firmar = (usuarioId: string, opciones: OpcionesToken = {}): Promise<string> =>
    new SignJWT({ role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256' })
      .setSubject(usuarioId)
      .setIssuer(opciones.emisor ?? EMISOR)
      .setAudience('authenticated')
      .setIssuedAt()
      .setExpirationTime(opciones.vence ?? '5m')
      .sign(opciones.clave ?? claves.privateKey);

  const pedir = async (ruta: string, opciones: OpcionesPedido = {}): Promise<RespuestaPrueba> => {
    const token = opciones.token ?? (opciones.usuario ? await firmar(opciones.usuario) : undefined);
    const respuesta = await fetch(`${url}${ruta}`, {
      method: opciones.metodo ?? 'GET',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(opciones.cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(opciones.cuerpo === undefined ? {} : { body: JSON.stringify(opciones.cuerpo) }),
      ...(opciones.formulario ? { body: opciones.formulario } : {}),
    });
    const tipo = respuesta.headers.get('content-type');
    const cuerpo: unknown = tipo?.includes('json')
      ? await respuesta.json()
      : new Uint8Array(await respuesta.arrayBuffer());
    return { estado: respuesta.status, cuerpo, tipo };
  };

  return { app, proveedor, almacen, firmar, pedir, cerrar: () => app.close() };
}

/** Crea una empresa con los 4 roles base y sus permisos. Devuelve el id de cada rol. */
export async function crearEmpresaConRoles(
  admin: PrismaClient,
  empresa: { id: string; ruc: string; razonSocial: string },
): Promise<Record<CodigoRolBase, string>> {
  await admin.empresa.create({ data: empresa });
  const ids: Partial<Record<CodigoRolBase, string>> = {};
  for (const [codigo, base] of Object.entries(ROLES_BASE) as [
    CodigoRolBase,
    (typeof ROLES_BASE)[CodigoRolBase],
  ][]) {
    const rol = await admin.rol.create({
      data: { empresaId: empresa.id, codigo, nombre: base.nombre },
    });
    await admin.rolPermiso.createMany({
      data: base.permisos.map((permiso) => ({ empresaId: empresa.id, rolId: rol.id, permiso })),
    });
    ids[codigo] = rol.id;
  }
  return ids as Record<CodigoRolBase, string>;
}
