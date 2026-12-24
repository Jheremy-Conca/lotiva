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

## 4b — Órdenes de compra

- **Número:** OC-00000001, correlativo por empresa. Sin serie configurable (no se pidió).
- **Estados:** Borrador → Emitida → Recibida parcial → Recibida; se anula con motivo desde
  Borrador o Emitida. Editar una emitida la devuelve a borrador, como la proforma. Con algo
  recibido ya no se edita ni se anula (los estados "recibida" los pone la recepción, 4c).
- **Datos:** proveedor (con copia de su documento y nombre), almacén donde se recibirá,
  moneda (en dólares, tipo de cambio informativo), entrega esperada, condición de pago y
  notas. El costo de inventario usará el tipo de cambio de la recepción.
- **Unidad de compra:** cada línea se compra en la unidad del producto u otra del mismo
  tipo (por ejemplo, kg para un producto en g). La recepción la convertirá a la unidad del
  producto (ejemplo 4 aprobado).
- **Costos sin IGV;** el IGV se calcula con la tasa que la empresa ya configuró para las
  proformas (por confirmar con el contador, como allí).
- **Quién:** solo Administrador y Encargado ven, crean, emiten y anulan órdenes, porque
  muestran costos. El rol Almacén recibirá desde la pantalla de recepción (4c).
- **Sin PDF por ahora:** no se pidió. Se puede agregar si la empresa envía la orden al
  proveedor desde el sistema.

## 4c — Recepción de compras

- **Número:** RC-00000001, correlativo por empresa. Fecha: el día de Lima en que se registra.
- **Qué se recibe:** una orden Emitida o Recibida parcial. Cada línea de la orden puede
  llegar en uno o varios lotes, con cantidad (en la unidad de compra), código de lote y
  vencimiento opcional. No se recibe más de lo que falta. Se pide la factura o la guía.
- **Lotes:** el código es único por producto (en mayúsculas). Si el lote ya existe, debe
  traer el mismo vencimiento.
- **Stock:** por lote y almacén, en la unidad del producto (2 kg de un producto en g suman
  2,000 g). Nunca queda negativo: lo revisa la API y también la base de datos.
- **Costo promedio ponderado:** por producto (todos los almacenes), en soles por unidad del
  producto, con 4 decimales. En dólares se usa el tipo de cambio de la recepción (por defecto,
  el de la orden). Ejemplos 1 y 4 aprobados, como pruebas.
- **Kardex:** cada recepción deja un movimiento por línea, que no se edita ni se borra, con
  los saldos que dejó (del lote y del producto) y el costo promedio.
- **Al mismo tiempo:** el movimiento y el stock se guardan juntos, con las filas bloqueadas
  y siempre en el mismo orden (documento → producto → lote). Dos recepciones a la vez no
  reciben de más ni dejan mal el promedio. El mismo envío repetido devuelve la misma
  recepción (la pantalla manda un identificador de solicitud).
- **Orden de compra:** pasa a Recibida parcial o Recibida según lo recibido. Una orden con
  recepciones (aunque se anulen) ya no se edita.
- **Anular:** con motivo, Administrador o Encargado. Retira del stock lo que ingresó, a su
  mismo costo (el promedio vuelve a como estaba si no hubo otros movimientos), y la orden
  vuelve a tenerlo por recibir. Si parte del lote ya salió, no se puede anular.
- **Quién:** Administrador, Encargado y Almacén reciben; solo Administrador y Encargado ven
  costos (a los demás la API no se los envía). Todos ven la lista de recepciones.
- **Pendiente para 4f:** consultar el stock por almacén y lote, y el kardex en pantalla.

## 4d (parte 1) — Ajustes de stock

La 4d se divide en dos: primero los ajustes y luego las transferencias entre almacenes.

- **Número:** AJ-00000001, correlativo por empresa. Fecha: el día de Lima en que se registra.
- **Tipos:** Inventario inicial y Entrada suman; Salida y Merma restan. Cada ajuste es de un
  tipo, en un almacén activo, con motivo obligatorio. En el kardex quedan como
  `inventario_inicial`, `ajuste_entrada`, `ajuste_salida` y `merma`.
- **Cantidades:** en la unidad del producto (la que muestra el stock), sin convertir.
- **Entradas:** por producto, uno o varios lotes con cantidad, código y vencimiento opcional.
  En un lote que ya existe, el vencimiento vacío conserva el suyo; si se escribe, debe ser el
  mismo. El costo (soles por unidad del producto) es opcional: vacío, entra al costo promedio
  actual; si el producto todavía no tiene costo, se pide. Solo quien ve costos puede escribirlo.
- **Salidas y merma:** salen al costo promedio y no lo cambian (ejemplo 1: 8 kg a S/ 23.0417
  son S/ 184.33). La persona escribe cuánto sale y la pantalla propone los lotes: primero el
  que entró primero a ese almacén, sin lotes vencidos (ejemplo 2: 12 kg → A 10 y B 2). Se puede
  cambiar lo que sale de cada lote, también elegir un lote vencido (solo sale por ajuste).
- **Stock nunca negativo:** la API revisa cada lote con la fila bloqueada, sumando las líneas
  del mismo ajuste: "Línea 1: solo hay 13 kg del lote B de P-00001 en Almacén principal"
  (ejemplo 3). Dos salidas de 8 kg a la vez con 13 kg: pasa una sola.
- **Repetir el envío** no duplica el ajuste (identificador de solicitud y bloqueo por solicitud).
- **No se anulan:** un ajuste no se edita ni se borra; un error se corrige con otro ajuste del
  tipo contrario. Así el kardex cuenta lo que pasó.
- **Quién:** Administrador, Encargado y Almacén ajustan; todos ven la lista. Los costos solo los
  ven Administrador y Encargado. Cada ajuste queda en la auditoría.

## 4d (parte 2) — Transferencias entre almacenes

Son raras, así que se mantienen simples.

- **Número:** TR-00000001, correlativo por empresa. Desde un almacén activo hacia otro almacén
  activo distinto, con una nota opcional.
- **Qué pasa:** por producto, la persona escribe cuánto pasa y la pantalla propone los lotes
  del origen igual que en una salida (primero en entrar, sin vencidos); se puede cambiar. Cada
  lote llega al destino con el mismo código y vencimiento. Un lote vencido también se puede
  mover si se elige (por ejemplo, a un almacén de descarte).
- **Kardex:** cada línea deja dos movimientos: `transferencia_salida` en el origen y
  `transferencia_entrada` en el destino, al costo promedio. El costo promedio no cambia,
  porque es por producto y no por almacén. En el destino, el lote cuenta como ingresado el día
  de la transferencia para proponer qué sale primero.
- **Stock nunca negativo:** igual que en los ajustes, con las filas bloqueadas. El stock de
  los dos almacenes se bloquea siempre en el mismo orden, para que dos transferencias en
  sentidos contrarios no se esperen una a la otra.
- **Repetir el envío** no la duplica. **No se anulan:** un error se corrige con otra
  transferencia de vuelta.
- **Quién:** Administrador, Encargado y Almacén transfieren; todos ven la lista. No muestra
  costos. Cada transferencia queda en la auditoría.

## 4e — Fraccionamiento

- **Número:** FR-00000001, correlativo por empresa. Un fraccionamiento es de un producto, un
  lote y un almacén activo.
- **Qué se anota:** la presentación del producto con la que se arman los envases (por
  ejemplo, "Bolsa 1 kg"), cuántos envases se armaron, la merma y una nota opcional. Se guarda
  copia del nombre de la presentación y de su contenido en la unidad del producto.
- **Stock (ejemplo 5):** sigue en el mismo lote y en la unidad del producto, porque se vende
  por cantidad. Solo sale la merma: de un saco de 25 kg, 24 bolsas de 1 kg y 0.8 kg de merma
  dejan el lote C con 24.2 kg (24 kg en bolsas y 0.2 kg a granel).
- **Merma:** sale al costo promedio, que no cambia, y queda en el kardex como
  `fraccionamiento_merma`. Puede ser cero; entonces no hay movimiento.
- **Revisiones:** envases más merma deben caber en el stock del lote (con la fila bloqueada).
  Un lote vencido no se fracciona. La presentación debe ser del producto. En productos por
  unidades, la merma va entera.
- La pantalla propone el lote que entró primero y muestra cómo queda antes de registrar.
- **Repetir el envío** no lo duplica. **No se anula:** un error se corrige con un ajuste.
- **Quién:** Administrador, Encargado y Almacén fraccionan; todos ven la lista. El costo de la
  merma solo lo ven Administrador y Encargado. Cada fraccionamiento queda en la auditoría.

## 4f (parte 1) — Stock y lotes por vencer

La 4f se divide en dos: primero el stock y los lotes; luego el kardex.

- **Stock:** productos con stock, por código, con el total en su unidad y el detalle por
  almacén. Se busca por código o nombre y se filtra por almacén. Quien ve costos ve también
  el costo promedio y el valor del stock (cantidad × promedio).
- **Lotes y vencimientos:** cada lote con stock en cada almacén, del que vence primero al
  último; los lotes sin vencimiento van al final. Marca "Vencido" y "Vence en N días" (por
  vencer: 30 días o menos, contados con el día de Lima). Se filtra por vencidos o por los que
  vencen en 30, 60 o 90 días, por almacén, y se busca por producto o lote.
- Solo leen: no cambian stock. Todos los roles los ven; los costos, solo Administrador y
  Encargado. Paginados en la API (50 por página).
- **Menú:** en el menú, "Stock" y "Lotes y vencimientos" quedan junto a los ajustes, las
  transferencias y el fraccionamiento.

## 4f (parte 2) — Kardex

- **Producto:** el kardex es de un producto, que se elige con el buscador. También se llega
  desde el código del producto en **Stock**, o desde un lote en **Lotes y vencimientos** (ya
  filtrado por ese lote y almacén).
- **Orden:** lo más reciente primero (por el orden en que ocurrieron los movimientos), 50 por
  página, paginado en la API.
- **Datos de cada movimiento:**
  - fecha (hora de Lima), tipo y motivo;
  - documento que lo originó, con enlace;
  - almacén, lote y cantidad (+ entra, − sale);
  - saldo del lote en ese almacén y saldo total del producto;
  - usuario.
- **Costos:** quien tiene `inventario.costos` ve también el costo unitario, el total y el
  promedio que quedó. Los demás ven cantidades y saldos, sin costos.
- **Filtros:** almacén, lote (código exacto), tipo de movimiento y rango de fechas (días de
  Lima, incluidos).
- **Saldos:** se muestran los que guardó cada movimiento al registrarse; no se recalculan.
- **Tipos de movimiento:** los tipos viven ahora en `@lotiva/shared`, con sus nombres para
  mostrar. La API los toma de ahí.
