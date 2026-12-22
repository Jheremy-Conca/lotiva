// Conexiones de la base de pruebas. Solo se aceptan bases cuyo nombre termina
// en "_pruebas", para no tocar nunca la base de desarrollo.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const archivoEnv = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

function requerida(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta ${nombre} para las pruebas de integración`);
  return valor;
}

/** Conexión de administración a la base de pruebas (dueña de las tablas). */
export const urlAdminPruebas = requerida('DATABASE_URL_PRUEBAS');

const admin = new URL(urlAdminPruebas);
export const nombreBasePruebas = decodeURIComponent(admin.pathname.slice(1));
if (!nombreBasePruebas.endsWith('_pruebas')) {
  throw new Error('DATABASE_URL_PRUEBAS debe apuntar a una base cuyo nombre termine en "_pruebas"');
}

/** Conexión de la API (rol lotiva_api) a la base de pruebas. */
export const urlApiPruebas = (() => {
  const api = new URL(requerida('DATABASE_URL_API'));
  api.host = admin.host;
  api.pathname = admin.pathname;
  return api.toString();
})();

/** Conexión de administración al mismo servidor, fuera de la base de pruebas. */
export const urlServidor = (() => {
  const servidor = new URL(urlAdminPruebas);
  servidor.pathname = '/postgres';
  return servidor.toString();
})();
