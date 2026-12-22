# Lotiva (nombre provisional)

ERP para empresas de insumos químicos, cosméticos, dermatológicos y gastronómicos en Perú.

## Requisitos

- Node 26 (ver `.nvmrc`)
- pnpm 12 (`corepack enable` o `npm i -g pnpm@12.30.1`)

## Comandos

| Acción                          | Comando                                |
| ------------------------------- | -------------------------------------- |
| Instalar                        | `pnpm install`                         |
| Desarrollar (web, api y worker) | `pnpm dev`                             |
| Typecheck                       | `pnpm typecheck`                       |
| Lint                            | `pnpm lint`                            |
| Pruebas                         | `pnpm test`                            |
| Build                           | `pnpm build`                           |
| Revisar formato                 | `pnpm format:check`                    |
| Migraciones                     | Se agregan en el paso de base de datos |

Copiar `.env.example` a `.env` y completarlo antes de `pnpm dev`.

## Estructura

```
apps/web      Next.js: interfaz (puerto 3000)
apps/api      NestJS: reglas de negocio y datos (puerto 3001)
apps/worker   pg-boss: tareas en segundo plano
packages/shared  esquemas Zod y tipos comunes
docs/decisiones  decisiones y su motivo
```
