# 0013 — Inventario y compras (paso 4)

Fecha: 2026-12-23

Respuestas del usuario y plan aprobado del paso 4. Se construye en tareas pequeñas
(4a a 4f); este documento se completa en cada una.

## Reglas confirmadas por el usuario

1. **Varios almacenes.** Cada empresa empieza con un "Almacén principal".
2. **Stock nunca negativo.** Una salida mayor que el stock del lote se rechaza.
3. **La proforma no reserva stock.** Reservará el pedido (paso 5).
4. **Costo promedio ponderado por producto, en soles.** Una compra en dólares se convierte
   con el tipo de cambio de esa compra. Las salidas no cambian el promedio.
5. **Salida de lotes: primero en entrar, primero en salir.** El sistema propone los lotes
   y la persona puede cambiarlos.
6. **Lote vencido:** no sale por despacho; solo por ajuste, con motivo.
7. **Merma:** se registra y se costea al promedio, sin límite.
8. **Compras:** proveedor y su factura, lote y vencimiento, costo y moneda, con orden de
   compra previa.
9. **Transferencias entre almacenes:** casi no se usan; se hacen simples.

## Permisos (plan aprobado)

| Acción                                           | Admin | Encargado | Almacén | Vendedor | Solo lectura |
| ------------------------------------------------ | ----- | --------- | ------- | -------- | ------------ |
| Ver stock y kardex                               | ✓     | ✓         | ✓       | ✓        | ✓            |
| Ver costos                                       | ✓     | ✓         | —       | —        | —            |
| Recibir compras, ajustar, transferir, fraccionar | ✓     | ✓         | ✓       | —        | —            |
| Proveedores y órdenes de compra                  | ✓     | ✓         | —       | —        | —            |
| Almacenes                                        | ✓     | —         | —       | —        | —            |
| Anular orden o recepción                         | ✓     | ✓         | —       | —        | —            |

Se agregó el rol base **Almacén** a cada empresa. Cada tarea suma sus permisos.

## 4a — Almacenes y proveedores

- **Almacenes:** nombre único por empresa (sin importar mayúsculas) y dirección opcional.
  No se borran: se desactivan. La empresa siempre conserva al menos uno activo.
  Se ven en Empresa → Almacenes; solo el administrador los cambia.
- **Proveedores:** RUC (validado) o identificación de proveedor extranjero (3 a 20 letras
  o números). El documento es único por empresa; si ya existe, se avisa y se ofrece abrir
  el proveedor. Datos de contacto en el mismo proveedor (contacto, teléfono, correo),
  porque suele haber uno solo. No se borran: se desactivan.
- Los cambios de almacenes y proveedores quedan en la auditoría.
