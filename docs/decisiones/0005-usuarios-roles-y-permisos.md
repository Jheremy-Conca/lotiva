# 0005. Usuarios, roles y permisos

- Fecha: 2026-12-22
- Estado: aceptada

## Reglas aprobadas por el usuario

- El rol Administrador siempre tiene todos los permisos; nadie puede cambiarlos.
- Una empresa siempre tiene al menos un Administrador activo: no se le puede
  quitar el rol ni desactivar al último.
- Nadie puede desactivarse a sí mismo.
- Desactivar a una persona la saca solo de esa empresa; sigue en las demás.
  No se borra: queda en la lista como desactivada y se puede reactivar.
- Los cambios de rol, de permisos y de estado quedan en la auditoría con el
  valor anterior y el nuevo.

## Cómo se aplica

- Los permisos se leen de la base de datos en cada petición: un cambio rige
  desde la siguiente acción de la persona, sin volver a iniciar sesión.
- La regla del último Administrador bloquea las filas de los Administradores
  (`SELECT ... FOR UPDATE`) durante el cambio. Así, dos cambios al mismo tiempo
  no pueden dejar a la empresa sin Administrador. Hay una prueba que lo comprueba.
- Los cambios de permisos de un rol también bloquean el rol, para que dos
  cambios simultáneos no se mezclen.
- Por ahora solo existen los 4 roles base; no se crean roles nuevos.
- A quien está desactivado no se le puede volver a invitar: hay que reactivarlo.

## Permisos que pide cada acción

| Acción                              | Permiso            |
| ----------------------------------- | ------------------ |
| Ver la lista de usuarios            | `usuarios.ver`     |
| Invitar                             | `usuarios.invitar` |
| Cambiar rol, desactivar y reactivar | `usuarios.editar`  |
| Ver roles y permisos                | `roles.ver`        |
| Cambiar los permisos de un rol      | `roles.editar`     |
