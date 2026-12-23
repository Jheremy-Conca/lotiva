import 'reflect-metadata';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { leerConfiguracion } from './configuracion.js';

const { API_PUERTO } = leerConfiguracion(process.env);
const app = await NestFactory.create(AppModule);
app.enableShutdownHooks();
// La web reutiliza las conexiones. Si la API cerrara una conexión libre justo cuando la web
// la vuelve a usar, la llamada fallaría (ECONNRESET). Por eso la API las cierra más tarde
// que la web (que las suelta a los pocos segundos).
const servidor = app.getHttpServer() as Server;
servidor.keepAliveTimeout = 65_000;
servidor.headersTimeout = 66_000;
await app.listen(API_PUERTO);
