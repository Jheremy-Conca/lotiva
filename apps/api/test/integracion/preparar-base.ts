// Antes de las pruebas: crea de cero la base de pruebas y aplica todas las
// migraciones. Así se comprueba que las migraciones funcionan desde una base vacía.
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { nombreBasePruebas, urlAdminPruebas, urlApiPruebas, urlServidor } from './entorno.js';

export default async function prepararBase(): Promise<void> {
  const servidor = new pg.Client({ connectionString: urlServidor });
  await servidor.connect();
  try {
    const base = servidor.escapeIdentifier(nombreBasePruebas);
    // Solo la base "_pruebas" (validado en entorno.ts); nunca la de desarrollo.
    await servidor.query(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`);
    await servidor.query(`CREATE DATABASE ${base}`);
  } finally {
    await servidor.end();
  }

  const entorno = {
    ...process.env,
    DATABASE_URL: urlAdminPruebas,
    DATABASE_URL_API: urlApiPruebas,
  };
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], { env: entorno, stdio: 'inherit' });
  execFileSync('pnpm', ['exec', 'tsx', 'scripts/configurar-rol-api.ts'], {
    env: entorno,
    stdio: 'inherit',
  });
}
