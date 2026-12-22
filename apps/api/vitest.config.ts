import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC compila los decoradores de NestJS con sus metadatos durante las pruebas.
const plugins = [swc.vite({ module: { type: 'es6' } })];

export default defineConfig({
  test: {
    projects: [
      { plugins, test: { name: 'unitarias', include: ['src/**/*.test.ts'] } },
      {
        plugins,
        test: {
          name: 'integracion',
          include: ['test/integracion/**/*.test.ts'],
          globalSetup: ['test/integracion/preparar-base.ts'],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
