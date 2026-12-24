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

Orden real (confirmado): pedido aprobado → el almacén lo prepara → se emite la factura →
sale la mercadería. La facturación y las series están en la sección "Facturación y series".
Impresión en A4, provisional.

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

Decidido sin preguntar, con la aprobación del usuario para hacerlo; se puede cambiar. El
usuario confirmó el ejemplo 4, la regla "primero el que vence antes" y los dos pasos.

0. **Dos pasos.** _Preparado_: el almacén elige lotes y cantidades; no sale del stock ni va al
   kardex, y lo del pedido sigue reservado. Se puede **corregir** (reemplaza lotes, cantidades
   y nota; si otra persona lo cambió antes, no se pisa) o **anular** con motivo y
   confirmación. _Despachado_: la mercadería sale del stock y queda en el kardex; ya no se
   corrige ni se anula. Si un lote **vence entre los dos pasos, no sale**: hay que corregir
   el despacho. Al preparar ya se revisa que el lote tenga ese stock; al despachar se revisa
   otra vez con las filas bloqueadas. Una base de datos con disparador impide que la API
   cambie las líneas de un despacho que ya no está preparado.
1. **Se despacha un pedido aprobado**, desde su almacén. Lo hacen Almacén, Encargado y
   Administrador (permiso nuevo `pedidos.despachar`). El Vendedor solo lo ve.
2. **Propuesta: primero el lote que vence antes** (los lotes sin vencimiento, al final; con el
   mismo vencimiento, el que ingresó antes). La persona puede cambiar las cantidades de cada
   lote. Es distinto del ajuste de salida, que sigue siendo "primero en entrar". Confirmado
   por el usuario y pasado a `CLAUDE.md`.
3. **Un lote vencido no sale por despacho** (solo por ajuste): se muestra con la marca
   "Vencido" y la API lo rechaza. Vence al terminar el día de su vencimiento, en Lima.
4. **Despacho parcial:** se puede sacar menos de lo pedido. Lo que falta sigue reservado. Lo
   reservado de un pedido aprobado es lo que pide menos lo que ya salió (lo preparado sigue
   reservado). Cuando sale todo, el pedido pasa a **Despachado** y deja de reservar.
5. **No se prepara más de lo que falta** (lo pedido menos lo preparado y lo despachado) de
   cada producto; al despachar no se toma ni stock reservado por otros pedidos (si
   una merma se llevó parte del stock), ni un lote de otro producto.
6. **Cada salida es un movimiento del kardex** ("Salida por despacho", al costo promedio), en
   la misma transacción, con el orden de bloqueo de siempre: pedido, costo de cada producto,
   stock de cada lote. Dos despachos a la vez no dejan stock negativo ni sacan más de lo pedido.
7. **Numeración** DE-00000001, única por empresa. Repetir la misma solicitud no crea otro
   despacho. Guarda copia del código, descripción, lote y vencimiento.
8. **Anular el pedido:** si tiene despachos preparados, primero se anulan; si alguno ya salió,
   el pedido no se anula: lo que salió se devolverá con la nota de crédito (5f).
9. **Opción de la empresa "Lote y vencimiento obligatorios"** (en Empresa → Inventario, solo
   con permiso para editar la empresa, queda en la auditoría). El lote ya era obligatorio; con la
   opción, toda recepción, inventario inicial y ajuste de entrada pide vencimiento. Por defecto
   está apagada; la primera empresa debe encenderla.

**Ejemplo 4** (ficticio; confirmado por el usuario): en el almacén hay L1 10 kg (vence 31/03/2027, ingresó primero), L2 15 kg (vence
31/01/2027, ingresó después) y L0 5 kg vencido. Un pedido aprobado de 20 kg:

- Se propone L2 15 y L1 5; L0 no se propone ni se puede elegir.
- Se prepara DE-00000001 con la propuesta: todavía no sale nada y sigue todo reservado. Se
  corrige a 12 kg de L2 y se despacha: el pedido sigue aprobado, faltan 8 kg reservados.
  Con 13 kg vigentes y 8 reservados, a otro pedido le quedan 5 kg.
- El segundo despacho propone L2 3 y L1 5 (DE-00000002): el pedido queda despachado.
- El kardex muestra las tres salidas con su despacho y su saldo.

Las pruebas usan años lejanos (2099) para que los lotes "vigentes" no venzan con el tiempo.

## Facturación y series (anotado, todavía no se programa)

Respuestas del usuario del 24/12/2026. Se programan en la 5c y la 5d.

1. **Una factura por entrega**, creada desde un **despacho preparado** (antes de que salga la
   mercadería), en la moneda de la venta: soles o dólares. Reemplaza la respuesta provisional
   "una factura por despacho, de lo despachado".
2. **IGV normal** en todas las ventas. La empresa indica que **no tiene** detracción,
   percepción, operaciones exoneradas ni inafectas, ni insumos fiscalizados. **El contador lo
   confirma antes de producción.** Las tasas siguen como configuración, no fijas en el código.
3. **Series configurables por empresa.** Valores iniciales de prueba, desde el número 1:

   | Documento                    | Serie |
   | ---------------------------- | ----- |
   | Factura                      | F100  |
   | Boleta                       | B100  |
   | Nota de crédito de factura   | FC01  |
   | Nota de crédito de boleta    | BC01  |
   | Guía de remisión (remitente) | T100  |

4. **La 5c ya no está bloqueada por el contador**: se puede programar con estos valores de
   prueba.
