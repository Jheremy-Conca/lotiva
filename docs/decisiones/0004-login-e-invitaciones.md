# 0004. Inicio de sesión e invitaciones

- Fecha: 2026-12-22
- Estado: aceptada

## Decisiones del usuario

- Solo se entra por invitación: nadie puede registrarse por su cuenta.
- Contraseña de mínimo 10 caracteres, con al menos una letra y un número.
- Los enlaces de invitación y de recuperación vencen a las 24 horas.
- Pantallas sencillas de acceso desde ya; se pulen en la tarea de pantallas.

## Cómo funciona

- **Supabase Auth** guarda las cuentas y contraseñas y envía los correos.
  La configuración está en `supabase/config.jsonc` y las plantillas de correo,
  en español, en `supabase/plantillas/`. En producción se repite la misma
  configuración en el panel de Supabase.
- **El navegador usa Supabase solo para iniciar sesión.** Todo dato pasa por la API.
  La web llama a la API desde su servidor, con el token de la sesión.
- **La API comprueba el token en cada petición** con las claves públicas de
  Supabase (JWKS): firma, emisor, audiencia y vencimiento. No llama a Supabase
  por cada petición. Luego arma la sesión desde la base de datos: empresas,
  empresa activa, rol y permisos. Las rutas son privadas salvo las marcadas `@Publica()`.
- **Empresa activa.** Se guarda en `usuarios.empresa_activa_id`. Solo vale si la
  persona sigue siendo miembro activo de esa empresa. Si no eligió ninguna y
  pertenece a una sola, se usa esa.
- **Invitar** pide el permiso `usuarios.invitar`. Si la persona no tiene cuenta,
  Supabase le envía el correo. Si ya tiene cuenta en otra empresa, solo se la
  agrega. Si el registro falla después de crear la cuenta, la cuenta se borra.
  Cada invitación queda en la auditoría.
- **La clave secreta de Supabase** (`SUPABASE_SECRET_KEY`) solo la usa la API.
  La web solo conoce la clave publicable.
- **Envío de correos detrás de una interfaz** (`ProveedorAuth`). Las pruebas
  usan una versión falsa, porque el CI no tiene Supabase. Los tokens de prueba se
  firman con una clave generada en cada ejecución.

## Base de datos

La migración `registro_usuarios` permite a la API crear el registro de una persona
invitada (solo con una empresa activa). También agrega `lotiva.usuario_por_correo`,
una función que, dado un correo, devuelve solo el id. Se usa para invitar a alguien
que ya está en otra empresa, porque RLS no deja ver a esa persona.
