# 0003. Base de datos y aislamiento entre empresas

- Fecha: 2026-12-22
- Estado: aceptada

## Decisión

- **Esquema propio `lotiva`.** Supabase publica por defecto las tablas de `public`
  en su API web. Nuestras tablas van en `lotiva`, que no se publica, y se quitan
  los permisos a los roles web de Supabase (`anon`, `authenticated`, `service_role`).
  En Supabase local también se apagó `auto_expose_new_tables`.
- **Dos conexiones.**
  - `DATABASE_URL` (administración): dueña de las tablas. La usan las migraciones,
    el seed y el worker.
  - `DATABASE_URL_API` (rol `lotiva_api`): la única que usa la API. No es
    superusuario, no tiene `BYPASSRLS` y no es dueña de ninguna tabla.
    La API se niega a arrancar si su conexión puede saltarse RLS.
- **Dos capas de aislamiento.**
  1. API: todo acceso pasa por `BaseDatosService.enEmpresa(...)`, que abre una
     transacción y fija `app.empresa_id` y `app.usuario_id` con los datos de la sesión.
  2. PostgreSQL: políticas RLS en cada tabla con esos valores. Sin ellos, la API no ve filas.
- **Integridad entre empresas.** Las membresías y los permisos apuntan al rol con
  `(empresa_id, rol_id)`, así no pueden usar un rol de otra empresa.
- **Auditoría inmutable.** `lotiva_api` solo puede leer y agregar registros, y
  solo a su propio nombre. No puede modificarlos ni borrarlos.
- **Roles no se borran.** La API puede crear y editar roles, no borrarlos.
- **Migraciones con Prisma.** Las políticas RLS se escriben a mano en SQL dentro
  de las migraciones. Cada tabla nueva debe traer sus `GRANT` y sus políticas.
- **Contraseña del rol de la API.** No va en las migraciones. En desarrollo y
  pruebas la fija `pnpm db:rol-api`. En otros entornos la fija una persona.

## Pruebas de integración

- Usan PostgreSQL real: Supabase local en desarrollo, `postgres:17` en el CI.
- Antes de correr, borran y crean de nuevo la base de pruebas, y aplican todas
  las migraciones desde cero. Solo aceptan una base cuyo nombre termine en
  `_pruebas`, para no tocar nunca la de desarrollo.
