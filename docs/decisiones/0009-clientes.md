# 0009 — Clientes (paso 2, tarea 2a)

Fecha: 2026-12-23

## Decisión

- **Un cliente se identifica por su documento** (RUC o DNI), único **dentro de cada empresa**.
  El mismo RUC puede ser cliente de dos empresas distintas. Lo cuidan la API y un índice único
  en PostgreSQL: si dos personas lo registran a la vez, se guarda uno y la otra recibe el aviso
  "ya existe" con el enlace al cliente.
- **RUC:** 11 dígitos, empieza en 10, 15, 16, 17 o 20, y el último es el dígito verificador
  (módulo 11). **DNI:** 8 dígitos. Se valida en el formulario, en la API y (el formato) en la
  base. No se consulta a SUNAT.
- **Datos:** nombre o razón social, dirección, vendedor asignado, notas y contactos (nombre,
  teléfono o WhatsApp, correo; hasta 20).
- **Vendedor asignado:** cualquier miembro activo de la empresa. La base exige que sea miembro
  de la misma empresa (llave foránea con `empresa_id`).
- **No se borran:** se desactivan, con confirmación. Los contactos sí se reemplazan al editar.
- **Auditoría:** alta, cambios (solo los campos que cambiaron) y desactivación, con textos del
  antes y el después.
- **Permisos** (tabla aprobada): todos ven clientes; Administrador, Encargado y Vendedor los
  crean y editan; Solo lectura no. La migración agrega estos permisos a los roles que ya
  existían.
- **Aislamiento:** RLS en `clientes` y `cliente_contactos`, igual que en las tablas base.
