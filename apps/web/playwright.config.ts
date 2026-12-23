import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

// El .env está en la raíz del monorepo (en CI las variables llegan por el entorno).
const archivoEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);

const enCI = Boolean(process.env['CI']);
const raiz = fileURLToPath(new URL('../..', import.meta.url));
// Opcional: usar un Chromium ya instalado en vez del que descarga Playwright.
const chromium = process.env['PLAYWRIGHT_CHROMIUM'];

export default defineConfig({
  testDir: './e2e',
  // Las pruebas cambian datos ficticios compartidos (sesión, permisos, empresa):
  // corren una por una para no pisarse.
  fullyParallel: false,
  workers: 1,
  forbidOnly: enCI,
  retries: enCI ? 1 : 0,
  reporter: enCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    locale: 'es-PE',
    timezoneId: 'America/Lima',
    trace: 'on-first-retry',
    ...devices['Desktop Chrome'],
    ...(chromium ? { launchOptions: { executablePath: chromium } } : {}),
  },
  // En local se reutiliza `pnpm dev` si ya está abierto; en CI se usa lo compilado.
  webServer: enCI
    ? [
        {
          command: 'pnpm --filter @lotiva/api start',
          cwd: raiz,
          url: 'http://localhost:3001/salud',
          timeout: 60_000,
        },
        {
          command: 'pnpm --filter @lotiva/web start',
          cwd: raiz,
          url: 'http://localhost:3000/iniciar-sesion',
          timeout: 60_000,
        },
      ]
    : {
        command: 'pnpm dev',
        cwd: raiz,
        url: 'http://localhost:3000/iniciar-sesion',
        reuseExistingServer: true,
        timeout: 180_000,
      },
});
