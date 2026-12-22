import { PgBoss } from 'pg-boss';
import { leerConfiguracion } from './configuracion.js';

// Esqueleto del worker: por ahora solo se conecta a pg-boss.
// Las tareas (PDF, facturación, correos) se agregan en sus módulos.
const { DATABASE_URL } = leerConfiguracion(process.env);
const boss = new PgBoss(DATABASE_URL);

boss.on('error', (error: unknown) => {
  console.error('Error en pg-boss', error);
});

await boss.start();
console.log('Worker en línea');

const detener = async (): Promise<void> => {
  await boss.stop();
  process.exit(0);
};
process.once('SIGTERM', () => void detener());
process.once('SIGINT', () => void detener());
