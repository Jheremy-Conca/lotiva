# 0006 — Pantalla de auditoría

Fecha: 2026-12-22

## Decisión

- La auditoría se consulta con `GET /auditoria`, con el permiso `auditoria.ver`.
- **Solo el Administrador** puede verla. `auditoria.ver` está en `PERMISOS_SOLO_ADMINISTRADOR`:
  - la API rechaza dárselo a otro rol ("Ese permiso es solo del Administrador");
  - aunque estuviera guardado en otro rol, no cuenta al calcular los permisos de la sesión;
  - en la pantalla Roles, su casilla está bloqueada.
- Listado de 20 en 20, del cambio más nuevo al más antiguo.
- Filtros: fecha desde y hasta, usuario que hizo el cambio y tipo de cambio.
- Las fechas del filtro son días de Lima. Perú no cambia de hora en el año, así que un día
  de Lima va de las 05:00 UTC a las 05:00 UTC del día siguiente.
- La API devuelve el antes y el después ya escrito en frases (por ejemplo
  "Rol: Vendedor → Encargado de área") y a quién se le hizo el cambio.
- El filtro "Tipo" muestra solo los cambios que existen hoy: invitación, cambio de rol,
  desactivación, reactivación y cambio de permisos. Cada módulo nuevo agrega los suyos.
- Los registros no se pueden modificar ni borrar: la conexión de la API solo tiene permiso
  para leer y agregar.

## Motivo

- La auditoría muestra quién hizo cada cambio en la empresa; por eso la ve solo quien la administra.
- Las frases se arman en la API para que la pantalla no repita reglas.
