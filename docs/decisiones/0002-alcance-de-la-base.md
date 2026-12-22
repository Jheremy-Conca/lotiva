# 0002. Alcance del paso 1 (base)

- Fecha: 2026-12-22
- Estado: aceptada por el usuario

## Decisiones del usuario

| Tema                | Decisión                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Roles               | Administrador, Encargado de área, Vendedor y Solo lectura. El administrador puede cambiar los permisos de cada rol.                 |
| Inicio de sesión    | Correo y contraseña, con recuperación por correo.                                                                                   |
| Alta de usuarios    | Invitación por correo; la persona crea su contraseña.                                                                               |
| Varias empresas     | Una persona puede pertenecer a varias. La empresa activa se guarda en el servidor y solo puede ser una donde la persona es miembro. |
| Auditoría           | Solo la ve quien tiene el permiso de ver auditoría (por defecto, el Administrador).                                                 |
| Datos de la empresa | RUC, razón social, nombre comercial, dirección y logo.                                                                              |
| Regla extra         | El último administrador de una empresa no puede quitarse ese rol.                                                                   |

## Entornos

- Desarrollo: Supabase en local (requiere Docker).
- Pruebas automáticas: PostgreSQL real, creado y borrado en cada ejecución del CI.
- Proyecto de Supabase de pruebas: para pruebas manuales.
- Render y Sentry: se conectan cuando existan las cuentas. Sentry queda apagado sin su clave.
