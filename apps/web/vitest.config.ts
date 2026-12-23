import { configDefaults, defineConfig } from 'vitest/config';

// Las pruebas de navegador (e2e/) las corre Playwright, no Vitest.
export default defineConfig({
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
});
