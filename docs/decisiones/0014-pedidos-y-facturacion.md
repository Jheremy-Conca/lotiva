# 0014 — Pedidos, despacho y facturación (paso 5)

Fecha: 2026-12-24

Respuestas del usuario y plan aprobado del paso 5. Se construye en tareas pequeñas; este
documento se completa en cada una. El orden y el estado de las etapas están en `docs/plan.md`.

## Respuestas del usuario

1. **PSE:** todavía no hay. Se conecta detrás de una interfaz propia; primero uno simulado.
2. **Comprobantes:** factura, boleta, nota de crédito y guía de remisión. La nota de venta es
   solo un documento interno del pedido, sin valor tributario.
3. **Flujo:** proforma → pedido → despacho → comprobante.
4. **Cobro:** contado por defecto, o crédito en cuotas.
5. **Permisos:** crear pedido (Vendedor, Encargado, Administrador); aprobar y anular
   (Encargado, Administrador); despachar (Almacén, Encargado, Administrador); emitir
   comprobantes y notas (Encargado, Administrador); ver (todos).

Provisional, por confirmar: se factura lo despachado, una factura por despacho, en la moneda
de la proforma, impresa en A4. Pendiente del contador, bloquea desde la 5c: series,
detracción, percepción, insumos fiscalizados, tasa y redondeo del IGV.

## Reglas de la primera empresa

Son configuración de cada empresa, nunca valores fijos en el código, y respetan el
aislamiento entre empresas. Se programan en la etapa que indica `docs/plan.md`:
lote y vencimiento obligatorios; proformas en dólares sin IGV; crédito a 15 o 30 días (más
pide aprobación); límite de crédito por cliente y bloqueo con deuda vencida; descuento del
vendedor con motivo, auditoría y tope configurable.

## 5a — Pedidos

1. **Se crea desde una proforma emitida o enviada**, no vencida, eligiendo el almacén del que
   saldrá. Copia cliente, líneas, precios, moneda, tipo de cambio e IGV: el pedido no cambia
   si después se edita el producto o el cliente.
2. **Una proforma, un pedido vigente.** Al crearlo, la proforma pasa a "aceptada" y ya no se
   puede anular. Si el pedido se anula, la proforma vuelve a "emitida".
3. **El vendedor** crea pedidos solo de sus proformas; Encargado y Administrador, de todas.
4. **Aprobar reserva el stock** del almacén elegido. No hay tabla de reservas: lo reservado
   es la suma de las líneas de los pedidos aprobados de ese almacén. En la 5b se restará lo
   despachado.
5. **Disponible = stock de lotes no vencidos − reservado**, nunca menor que cero. Si un
   producto aparece en varias líneas, se suman.
6. **Si no alcanza, no se aprueba** (ejemplo 3: 25 kg en stock; A aprueba 20; B de 8 se
   rechaza "solo hay 5 kg disponibles"; anulado A, vuelve a haber 25).
7. **Aprobaciones simultáneas** se ordenan bloqueando las filas de los productos, igual que
   las demás salidas de stock: de dos pedidos que no caben juntos, solo uno se aprueba.
8. **Lo reservado no sale por otro camino.** El ajuste de salida y la transferencia no pueden
   usar el stock reservado. La merma, el fraccionamiento y la anulación de una recepción sí,
   porque registran hechos que ya ocurrieron; el pedido afectado se verá al despachar.
9. **Anular** pide motivo y confirmación, libera la reserva y queda en la auditoría.
10. **Numeración** PE-00000001, única por empresa. Repetir la misma solicitud no crea otro
    pedido.

## 5b — Despacho

Decidido sin preguntar, con la aprobación del usuario para hacerlo; se puede cambiar.

1. **Se despacha un pedido aprobado**, desde su almacén. Lo hacen Almacén, Encargado y
   Administrador (permiso nuevo `pedidos.despachar`). El Vendedor solo lo ve.
2. **Propuesta: primero el lote que vence antes** (los lotes sin vencimiento, al final; con el
   mismo vencimiento, el que ingresó antes). La persona puede cambiar las cantidades de cada
   lote. Es distinto del ajuste de salida, que sigue siendo "primero en entrar": `CLAUDE.md`
   dice "primero en entrar" para todas las salidas; se propone cambiar esa regla a "en el
   despacho, primero el que vence antes".
3. **Un lote vencido no sale por despacho** (solo por ajuste): se muestra con la marca
   "Vencido" y la API lo rechaza. Vence al terminar el día de su vencimiento, en Lima.
4. **Despacho parcial:** se puede sacar menos de lo pedido. Lo que falta sigue reservado. Lo
   reservado de un pedido aprobado es lo que pide menos lo que ya salió. Cuando sale todo, el
   pedido pasa a **Despachado** y deja de reservar.
5. **No sale más de lo que falta** de cada producto, ni stock reservado por otros pedidos (si
   una merma se llevó parte del stock), ni un lote de otro producto.
6. **Cada salida es un movimiento del kardex** ("Salida por despacho", al costo promedio), en
   la misma transacción, con el orden de bloqueo de siempre: pedido, costo de cada producto,
   stock de cada lote. Dos despachos a la vez no dejan stock negativo ni sacan más de lo pedido.
7. **Numeración** DE-00000001, única por empresa. Repetir la misma solicitud no crea otro
   despacho. Guarda copia del código, descripción, lote y vencimiento.
8. **No se edita ni se anula** un despacho por ahora. Un pedido con despachos ya no se puede
   anular: lo que salió se devolverá con la nota de crédito (5f).
9. **Opción de la empresa "Lote y vencimiento obligatorios"** (en Empresa → Inventario, solo
   con permiso para editar la empresa, queda en la auditoría). El lote ya era obligatorio; con la
   opción, toda recepción, inventario inicial y ajuste de entrada pide vencimiento. Por defecto
   está apagada; la primera empresa debe encenderla.

**Ejemplo 4** (ficticio; lo armé desde los criterios de la etapa, falta que el usuario lo
confirme): en el almacén hay L1 10 kg (vence 31/03/2027, ingresó primero), L2 15 kg (vence
31/01/2027, ingresó después) y L0 5 kg vencido. Un pedido aprobado de 20 kg:

- Se propone L2 15 y L1 5; L0 no se propone ni se puede elegir.
- Se despachan 12 kg de L2 (DE-00000001): el pedido sigue aprobado, faltan 8 kg reservados.
  Con 13 kg vigentes y 8 reservados, a otro pedido le quedan 5 kg.
- El segundo despacho propone L2 3 y L1 5 (DE-00000002): el pedido queda despachado.
- El kardex muestra las tres salidas con su despacho y su saldo.

Las pruebas usan años lejanos (2099) para que los lotes "vigentes" no venzan con el tiempo.
