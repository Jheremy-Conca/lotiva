import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { leerConfiguracion } from './configuracion.js';

const { API_PUERTO } = leerConfiguracion(process.env);
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
await app.listen(API_PUERTO);
