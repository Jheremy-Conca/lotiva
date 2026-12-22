// Modo desarrollo para la API y el worker, igual en Windows, macOS y Linux.
// Compila una vez, luego recompila al guardar y reinicia el programa.
// Uso (desde la carpeta de la app): node ../../scripts/desarrollar.mjs dist/main.js
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const entrada = process.argv[2];
if (!entrada) throw new Error('Indica el archivo a ejecutar, por ejemplo dist/main.js');

const tsc = createRequire(join(process.cwd(), 'package.json')).resolve('typescript/bin/tsc');
const compilar = ['-p', 'tsconfig.build.json'];

const inicial = spawnSync(process.execPath, [tsc, ...compilar], { stdio: 'inherit' });
if (inicial.status !== 0) process.exit(inicial.status ?? 1);

const procesos = [
  spawn(process.execPath, [tsc, ...compilar, '--watch', '--preserveWatchOutput'], {
    stdio: 'inherit',
  }),
  spawn(process.execPath, ['--watch-path=dist', '--env-file-if-exists=../../.env', entrada], {
    stdio: 'inherit',
  }),
];

const detener = () => {
  for (const proceso of procesos) proceso.kill();
  process.exit(0);
};
process.on('SIGINT', detener);
process.on('SIGTERM', detener);
