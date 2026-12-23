# Lotiva (nombre provisional)

ERP para empresas de insumos químicos, cosméticos, dermatológicos y gastronómicos en Perú.

## Requisitos

- Node 26 (ver `.nvmrc`)
- pnpm 12 (`corepack enable` o `npm i -g pnpm@12.30.1`)
- Docker Desktop, para Supabase en local

## Primera vez

1. `pnpm install`
2. Abrir Docker Desktop y ejecutar `pnpm supabase:iniciar`. La primera vez tarda varios minutos.
3. Copiar `.env.example` a `.env` y completarlo:
   - `PUBLISHABLE_KEY` y `SECRET_KEY` salen de `pnpm exec supabase status`.
   - Cambiar la contraseña de `DATABASE_URL_API` por una larga (16+ caracteres).
   - Elegir una `SEED_CONTRASENA` (10+ caracteres, con letras y números).
4. `pnpm db:migrar`
5. `pnpm db:rol-api`
6. `pnpm db:seed`: crea dos empresas ficticias y dos usuarios de prueba,
   `admin.norte@demo.test` y `admin.sur@demo.test`, con la contraseña `SEED_CONTRASENA`.
7. `pnpm dev`, y abrir http://localhost:3000

## Direcciones en local

| Qué                                     | Dónde                  |
| --------------------------------------- | ---------------------- |
| Web                                     | http://localhost:3000  |
| API                                     | http://localhost:3001  |
| Supabase Studio (ver tablas)            | http://127.0.0.1:54323 |
| Mailpit (correos de invitación y clave) | http://127.0.0.1:54324 |

En local, los correos no salen a internet: todos llegan a Mailpit.

## Comandos

| Acción                          | Comando                                      |
| ------------------------------- | -------------------------------------------- |
| Instalar                        | `pnpm install`                               |
| Desarrollar (web, api y worker) | `pnpm dev`                                   |
| Typecheck                       | `pnpm typecheck`                             |
| Lint                            | `pnpm lint`                                  |
| Pruebas                         | `pnpm test`                                  |
| Pruebas de integración          | `pnpm test:integracion`                      |
| Pruebas de navegador            | `pnpm test:e2e`                              |
| Build                           | `pnpm build`                                 |
| Revisar formato                 | `pnpm format:check`                          |
| Supabase local                  | `pnpm supabase:iniciar` / `supabase:detener` |
| Migraciones                     | `pnpm db:migrar`                             |
| Rol de la API y datos ficticios | `pnpm db:rol-api`, `pnpm db:seed`            |

## Pruebas de navegador

Necesitan Supabase local encendido, con `pnpm db:seed` ya ejecutado. La primera vez, instalar el
navegador de pruebas:

```bash
pnpm --filter @lotiva/web exec playwright install chromium
```

Luego `pnpm test:e2e`. Si `pnpm dev` está abierto, lo usa; si no, lo abre solo. Cada corrida deja
personas invitadas de prueba (`e2e-…@demo.test`) en la base local.

## Estructura

```
apps/web      Next.js: interfaz (puerto 3000)
apps/api      NestJS: reglas de negocio y datos (puerto 3001)
apps/worker   pg-boss: tareas en segundo plano
packages/shared  esquemas Zod y tipos comunes
supabase      configuración de Supabase local y plantillas de correo
docs/decisiones  decisiones y su motivo
```
