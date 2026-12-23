# 0011 — Importar clientes y productos desde Excel (paso 2, tarea 2c)

Fecha: 2026-12-23

## Decisión

- **Paquetes:** `read-excel-file` para leer y `write-excel-file` para la plantilla (licencia
  MIT, aprobados por el usuario). Se usan solo en la API; la web usa `write-excel-file` solo
  en sus pruebas. Se descartaron `xlsx` (SheetJS en npm, abandonado y con alertas de
  seguridad) y ExcelJS (sin versiones recientes y con muchas dependencias).
- **Flujo:** descargar la plantilla → subir el archivo → revisar fila por fila (Nuevo,
  Cambia, Sin cambios, Error, con el motivo) → confirmar. Revisar no guarda nada.
- **Todo o nada:** se guarda en una sola transacción. Si alguna fila tiene error, no se
  guarda ninguna. Al confirmar, la API vuelve a leer el archivo y a revisarlo con las filas
  afectadas bloqueadas, porque los datos pudieron cambiar desde la revisión.
- **El mismo archivo no se importa dos veces:** la tabla `importaciones` guarda la huella
  SHA-256 del archivo, única por empresa y tipo. Además, al confirmar se exige la huella del
  archivo revisado, y solo corre una importación del mismo tipo a la vez por empresa.
- **Límites:** 5 MB y 5000 filas (aprobados por el usuario).
- **Columnas:** se reconocen por su título, sin importar el orden, las mayúsculas ni las
  tildes. Las columnas que no se usan se avisan.
- **Clientes:** se identifican por tipo y número de documento. Si ya existe, se actualiza.
  Un DNI que Excel guardó como número recupera sus ceros de la izquierda. El vendedor se
  indica con su correo. Un contacto se agrega solo si el cliente no tiene uno con ese
  nombre.
- **Productos:** sin código es nuevo y recibe el siguiente código de la empresa; con el
  código del sistema, actualiza ese producto. Las presentaciones se escriben
  "Nombre: cantidad unidad" separadas por punto y coma, y reemplazan a las que tenía. Se
  aplican las mismas reglas de unidades que en la pantalla. Una categoría que no existe se
  crea; una desactivada es un error. Se avisa si un producto nuevo se llama casi igual que
  otro (sin contar mayúsculas, tildes ni signos), pero no se bloquea.
- **Celdas vacías:** en un registro que ya existe, no cambian nada. Para borrar un dato, se
  hace desde la pantalla.
- **Auditoría:** cada cliente o producto creado o cambiado queda registrado igual que si se
  hiciera a mano.
- **Permisos:** permiso nuevo "Importar clientes y productos desde Excel" para Administrador
  y Encargado (tabla aprobada). Además hace falta poder crear y editar lo que se importa.
- **Aislamiento:** RLS en `importaciones`. Un código o documento de otra empresa no se
  encuentra ni se cambia.
