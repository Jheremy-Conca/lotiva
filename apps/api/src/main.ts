import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

const PUERTO_POR_DEFECTO = 3001;

async function iniciar(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const puerto = Number(process.env['API_PUERTO'] ?? PUERTO_POR_DEFECTO);
  await app.listen(puerto);
}

await iniciar();
