// Modo desarrollo para la API y el worker, igual en Windows, macOS y Linux.
// Compila una vez, luego recompila al guardar y reinicia el programa.
// Uso (desde la carpeta de la app): node ../../scripts/desarrollar.mjs dist/main.js
//
// No usamos `node --watch-path`: en Windows vigila mucho más que la carpeta indicada
// (node_modules, la caché de Next.js) y reinicia el programa a cada rato.
// Aquí se vigila solo la carpeta del archivo compilado.
import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const entrada = process.argv[2];
if (!entrada) throw new Error('Indica el archivo a ejecutar, por ejemplo dist/main.js');

const tsc = createRequire(join(process.cwd(), 'package.json')).resolve('typescript/bin/tsc');
const compilar = ['-p', 'tsconfig.build.json'];

const inicial = spawnSync(process.execPath, [tsc, ...compilar], { stdio: 'inherit' });
if (inicial.status !== 0) process.exit(inicial.status ?? 1);

const compilador = spawn(process.execPath, [tsc, ...compilar, '--watch', '--preserveWatchOutput'], {
  stdio: 'inherit',
});

let programa = null;
let deteniendo = false;

const iniciar = () => {
  programa = spawn(process.execPath, ['--env-file-if-exists=../../.env', entrada], {
    stdio: 'inherit',
  });
};

// Reinicia esperando a que el programa anterior termine, para liberar el puerto.
const reiniciar = () => {
  if (deteniendo) return;
  const anterior = programa;
  if (!anterior || anterior.exitCode !== null || anterior.signalCode !== null) {
    iniciar();
    return;
  }
  anterior.once('exit', () => {
    if (!deteniendo) iniciar();
  });
  anterior.kill();
};

// tsc escribe varios archivos seguidos: se espera a que termine antes de reiniciar.
let espera;
watch(resolve(dirname(entrada)), { recursive: true }, (_evento, archivo) => {
  if (!archivo || !String(archivo).endsWith('.js')) return;
  clearTimeout(espera);
  espera = setTimeout(() => {
    console.log(`Cambio en ${dirname(entrada)}: reiniciando ${entrada}`);
    reiniciar();
  }, 300);
});

iniciar();

const detener = () => {
  deteniendo = true;
  compilador.kill();
  programa?.kill();
  process.exit(0);
};
process.on('SIGINT', detener);
process.on('SIGTERM', detener);
