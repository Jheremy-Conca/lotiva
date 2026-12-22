import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Carga ../../.env si existe (en CI las variables llegan por el entorno).
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

// Las migraciones usan la conexión de administración (dueña de las tablas).
// La API usa otra conexión, sin permiso para saltarse RLS (DATABASE_URL_API).
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
});
