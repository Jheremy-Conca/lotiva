# 0001. Monorepo y versiones base

- Fecha: 2026-12-22
- Estado: aceptada

## Decisión

- Monorepo con pnpm workspaces: `apps/web`, `apps/api`, `apps/worker` y `packages/shared`.
- Node 26 LTS, fijado en `.nvmrc` y en `engines`. pnpm fijado en `packageManager`.
- Todo el código usa módulos ES (`"type": "module"`), porque NestJS 12 solo se publica así.
- TypeScript en modo estricto, con una configuración base común (`tsconfig.base.json`).
- `packages/shared` se compila a `dist/`; las apps lo usan ya compilado.
- El nombre visible del sistema está en `packages/shared/src/marca.ts`.
- CI en GitHub Actions: formato, typecheck, lint (sin advertencias), pruebas y build.
  Las acciones se fijan por commit para que no cambien sin aviso.

## Versiones que no son la última publicada

| Paquete               | Versión usada      | Motivo                                                                                                                                                |
| --------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript            | 6.0.3 (no 7.x)     | typescript-eslint y la configuración de ESLint de Next aceptan hasta `<6.1`.                                                                          |
| ESLint                | 9.39.5 (no 10.x)   | Los plugins que usa la configuración de Next aceptan hasta ESLint 9. La versión 9 figura como "deprecated": revisar cuando los plugins acepten la 10. |
| NestJS                | 12.6.3 (no 12.7.x) | Las 12.7.x tenían menos de un día de publicadas.                                                                                                      |
| globals               | 17.15.0            | Mismo motivo.                                                                                                                                         |
| Prisma (próximo paso) | 7.x estable        | La etiqueta `latest` de npm apunta a una versión candidata (8.0.0-rc).                                                                                |

## Protecciones de instalación

- pnpm no instala versiones publicadas hace muy poco (protección ante paquetes
  comprometidos). No se agregan excepciones: se elige una versión anterior.
- Solo los paquetes listados en `allowBuilds` (`pnpm-workspace.yaml`) pueden
  ejecutar scripts al instalarse. Hoy: `@swc/core`.
- La telemetría de Next.js se desactiva en CI con `NEXT_TELEMETRY_DISABLED=1`.

## Versiones forzadas (overrides)

En `pnpm-workspace.yaml` se fuerzan versiones corregidas de dependencias
internas de la CLI de Prisma, por alertas de seguridad altas:

| Paquete | De     | A      | Alerta                                |
| ------- | ------ | ------ | ------------------------------------- |
| effect  | 3.20.0 | 3.22.6 | GHSA-7589-6fvf-x4pw                   |
| mysql2  | 3.24.4 | 3.26.6 | GHSA-f763-mv98-7rv9 (no usamos MySQL) |

Son cambios menores dentro de la misma versión mayor. Quitar cuando Prisma los actualice.

- `esbuild` no ejecuta su script de instalación (`allowBuilds: false`): no lo necesita.
