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
