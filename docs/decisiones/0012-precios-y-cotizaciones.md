# 0012 — Precios y proformas (paso 3)

Fecha: 2026-12-23

Decisiones del paso 3. Las de descuento, nombre, numeración, vigencia y unidad las confirmó
el usuario a partir de una proforma real (que no se sube al repositorio). Las demás son las
opciones recomendadas y se pueden cambiar cuando el usuario las revise. Las que dependen
del contador están marcadas.

## Precios

1. **Se vende por cantidad, en la unidad del producto.** Cada producto se cotiza en la
   unidad con que está registrado (g, kg, ml, L o unidad), con un precio por esa unidad.
   No se cotiza por presentación (balde, saco…). Sin escalas por cantidad.
2. **Precio de referencia de un cliente:** el de la última proforma **emitida** que tenga
   ese insumo para ese cliente (antes: aprobada; ver "Sin aprobación previa").
3. **Si nunca se le cotizó:** se propone el **precio de lista** del producto. Si no hay,
   el vendedor lo escribe.
4. **No vence:** se muestra la fecha de la última proforma para que el vendedor decida.

## Proformas

5. **Nombre:** el documento se llama **Proforma**.
6. **Numeración:** serie + número de 8 dígitos (por ejemplo, PF01 - 00000001), correlativa
   por empresa. La serie y el número inicial se configuran, para poder continuar la
   numeración que la empresa ya usa.
7. **Monedas:** soles (PEN) y dólares (USD). Cada proforma usa una sola. Si es en dólares,
   se guarda el tipo de cambio escrito por el vendedor (hasta 3 decimales), solo como dato
   informativo: los precios no se convierten.
8. **IGV:** los precios se escriben **sin IGV** (valor unitario). La proforma muestra
   gravado, IGV y total. La tasa es un dato de cada empresa, con **18 %** por defecto
   (**confirmar con el contador**, igual que si algún insumo está exonerado).
9. **Vigencia:** días por defecto configurables por empresa (0 = vence el mismo día),
   editables en cada proforma.
10. **Sin descuentos:** si hace falta, se cambia el precio unitario. (Reemplazado por la
    decisión 0016: descuento por línea con motivo y tope.)
11. **Redondeo:** precios unitarios con hasta 4 decimales; importes y totales con 2,
    redondeando la mitad hacia arriba (0.005 → 0.01).
12. **Editar una emitida:** vuelve a Borrador y hay que emitirla de nuevo; la auditoría
    guarda qué cambió (antes: una aprobada volvía a "Por aprobar").
13. **Insumo no registrado:** no se puede cotizar. Se registra primero, desde la misma
    pantalla.
14. **Stock:** no se revisa hasta el paso 4 (inventario).
15. **Sin aprobación previa:** el vendedor emite su propia proforma (antes la aprobaba otra
    persona; ver "Sin aprobación previa").
16. **Estados:** Borrador → Emitida → Enviada → Aceptada / Vencida. Se puede anular con
    motivo; no se borra.
17. **PDF:** logo y datos de la empresa, número, fechas de emisión y vencimiento, moneda,
    datos del cliente, líneas (código, descripción, unidad, cantidad, valor unitario,
    valor de venta), gravado, IGV, total, total en letras, condiciones de pago y vendedor.
18. **Condiciones de pago:** lista por empresa, con opción de escribir otra.

## Cálculo

- Valor de venta de la línea = cantidad × valor unitario, redondeado a 2.
- Gravado = suma de los valores de venta.
- IGV = gravado × tasa / 100, redondeado a 2.
- Total = gravado + IGV.
- Todo con enteros grandes sobre el texto, sin `number` de JavaScript. El cálculo vive en
  `packages/shared` para que la pantalla y la API usen exactamente el mismo.

## Ejemplos (son pruebas; ficticios, con la misma forma que una proforma real)

| Caso                          | Resultado                                   |
| ----------------------------- | ------------------------------------------- |
| 400 g a 2.80 el gramo         | 1,120.00                                    |
| 15 kg a 42.00 el kg           | 630.00                                      |
| 0.50 kg a 360.00 el kg        | 180.00                                      |
| 2.5 L a 8.00 el litro         | 20.00                                       |
| 7 a 12.3456                   | 86.42 (86.4192 redondeado)                  |
| 1 a 10.005                    | 10.01 (la mitad sube)                       |
| 1 a 10.0049                   | 10.00                                       |
| Gravado 1,930.00 con IGV 18 % | IGV 347.40, total 2,277.40                  |
| Gravado 0.25 con IGV 18 %     | IGV 0.05 (0.045, la mitad sube), total 0.30 |

## Tareas

- 3a: estas decisiones y el cálculo, con pruebas.
- 3b: configuración de proformas por empresa (serie y número inicial, IGV, vigencia,
  condiciones de pago).
- 3c: precio de lista por producto.
- 3d: crear y editar proformas, con el precio de referencia.
- 3e: aprobar, estados y anular.
- 3f: PDF.

## Configuración de proformas (tarea 3b)

- Se guarda por empresa en `configuraciones_proformas`. Mientras no se guarde, se usan los
  valores iniciales: serie PF01, siguiente número 1, IGV 18 %, 0 días de vigencia y sin
  condiciones de pago.
- **Cada serie lleva su propio correlativo** (en `numeraciones`, tipo `proforma:SERIE`).
  Cambiar de serie no reinicia ni pierde el número de la anterior.
- El siguiente número se puede cambiar para continuar la numeración actual. Cuando existan
  proformas (tarea 3d), no se podrá poner un número ya usado en esa serie.
- La ven todos los que pueden ver la empresa; la cambia quien puede editar la empresa.
  Los cambios quedan en la auditoría.
- En el código, el módulo de cotizaciones se llama `proformas`, como lo llama la empresa.

## Precio de lista (tarea 3c)

- Cada producto puede tener un precio de lista: valor unitario **sin IGV** por su unidad
  base, en soles o dólares, con hasta 4 decimales. Es opcional.
- Lo ponen, cambian o quitan quienes pueden editar productos (Administrador y Encargado). El
  Vendedor y Solo lectura lo ven en la lista y en la ficha. Si más adelante se quiere separar
  quién cambia precios de quién edita productos, se agrega un permiso propio.
- Cada cambio queda en la auditoría con el valor anterior y el nuevo.
- Como el precio es por la unidad base, **si la unidad base cambia, el precio se quita**
  (al editar o al importar desde Excel), con el motivo en la auditoría. La pantalla y la
  vista previa de la importación lo avisan antes de guardar.
- La importación desde Excel no toca el precio de lista en los demás casos.

## Crear y editar proformas (tarea 3d)

Se entrega en dos partes: primero la API con sus pruebas (3d-1) y después las pantallas (3d-2).

- **Número:** se asigna al crear, con la serie y el correlativo configurados. Diez proformas
  creadas a la vez reciben números distintos y seguidos. Ya no se puede configurar un
  siguiente número que ya se usó en la serie.
- **Fecha de emisión:** el día de Lima en que se crea; no se cambia. Vencimiento = emisión +
  días de vigencia.
- **Vendedor:** quien la crea. No cambia aunque la edite otra persona.
- **Copia de datos:** se guardan el documento, nombre y dirección del cliente, y el código,
  nombre y unidad de cada producto. Si después cambian, la proforma no cambia.
- **IGV:** la tasa de la configuración al crearla queda guardada en la proforma.
- **Editar:** por ahora solo un borrador. El Vendedor edita solo las suyas; Encargado y
  Administrador, todas (permiso "Editar proformas de otros vendedores").
- **Permisos nuevos:** Ver proformas (todos los roles), Crear proformas y editar las propias (hoy: "Crear, editar y emitir sus propias proformas")
  (Encargado y Vendedor), Editar proformas de otros vendedores (Encargado). El
  Administrador tiene todos.
- **Precio sugerido** al agregar un producto: el de la última proforma emitida, enviada o
  aceptada a ese cliente, en la misma moneda; si no hay, el precio de lista si está en esa
  moneda; si no, ninguno y el vendedor lo escribe. Los precios no se convierten de moneda.
- **No se borran:** la API no tiene permiso para borrar proformas en la base.
- Cliente o producto desactivado: no se puede usar en una proforma.

## Aprobar, rechazar y anular (tarea 3e)

- **Flujo:** Borrador → (Enviar a aprobación) → Por aprobar → Aprobada o Rechazada.
  Cualquiera puede ser anulada con motivo, salvo una ya anulada.
- **Enviar a aprobación:** el dueño, o quien edita proformas de otros vendedores.
- **Aprobar y rechazar:** permiso nuevo "Aprobar o rechazar proformas de otros" (Encargado).
  **Nadie aprueba ni rechaza su propia proforma**; la base de datos también lo impide.
  Rechazar pide motivo.
- **Versión revisada:** quien aprueba indica qué versión vio. Si el vendedor la cambió
  mientras tanto, la API no la aprueba y pide volver a abrirla. Dos aprobaciones a la vez:
  solo una pasa.
- **Editar después de revisar:** se pueden editar las proformas por aprobar, rechazadas y
  aprobadas; al guardar vuelven a "Por aprobar" y se borra la revisión anterior. Una
  aprobada que se edita deja de contar como precio de referencia hasta que se apruebe otra vez.
- **Anular:** permiso nuevo "Anular proformas" (Encargado). Pide confirmación y motivo, guarda
  quién y cuándo, y no se deshace. Una anulada no se edita ni se envía.
- **Auditoría:** cada cambio de estado queda con el estado anterior, el nuevo y el motivo.
- Los estados Enviada, Aceptada y Vencida quedan para más adelante.
- **Reemplazado:** la aprobación y el rechazo se quitaron después; ver "Sin aprobación previa".

## PDF de la proforma (tarea 3f)

- **Dónde se genera:** en la API, al momento de pedirlo, con la librería `pdfkit`. No se
  guarda: siempre sale con los datos guardados en la proforma (cliente, descripción, precio
  e impuestos copiados al emitirla), así que dos descargas dan lo mismo. No se usa el worker
  porque una proforma tarda milisegundos y el vendedor la necesita al instante; el worker
  queda para comprobantes electrónicos y correos.
- **Quién lo ve:** quien tiene "Ver proformas", solo de su empresa.
- **Marca de agua:** Borrador sale con "BORRADOR – NO VÁLIDA"; Anulada, con "ANULADA".
  Emitida sale limpia: es la que se envía al cliente.
- **Diseño:** A4. Arriba, logo, razón social, RUC, dirección y un texto configurable; a la
  derecha, una caja con "PROFORMA" y el número. Luego cliente, fechas, moneda, condición de
  pago y vendedor; la tabla (código, descripción, unidad en palabras, cantidad, valor
  unitario sin IGV y valor de venta); el total en letras, gravado, IGV y total; y un texto
  de pie configurable (por ejemplo, cuentas bancarias). Con muchos productos sigue en
  otras hojas repitiendo la cabecera de la tabla.
- **Textos del PDF:** se configuran en Empresa → Proformas (encabezado hasta 200 caracteres,
  pie hasta 1000). Quedan en la auditoría.
- **Logo:** el PDF acepta PNG o JPG. Si el logo es WebP o no se puede leer, el PDF sale sin
  logo en lugar de fallar.

## Sin aprobación previa (cambio tras probar el paso 3)

Fecha: 2026-12-23

Al probar el paso 3, el usuario explicó cómo trabaja la empresa: el vendedor cotiza y manda
la proforma directo al cliente. Lo que se aprueba es el **pedido**, cuando el cliente acepta
o paga. Se quitó la aprobación de proformas:

- **Flujo:** Borrador → (Emitir) → Emitida. Emite el dueño, o quien edita proformas de
  otros vendedores. Pide confirmación e indica la versión que se vio: si cambió mientras
  tanto, la API no la emite. Dos emisiones a la vez: solo una pasa.
- **Emitida:** PDF sin marca de agua y sus precios cuentan como referencia del cliente. Se
  guarda quién la emitió y cuándo.
- **Editar una emitida:** vuelve a Borrador, se borra la emisión y deja de ser precio de
  referencia hasta que se emita de nuevo.
- **Anular:** igual que antes (Encargado y Administrador, con confirmación y motivo).
- **Permisos:** se quitó "Aprobar o rechazar proformas de otros". Emitir va con "Crear
  proformas" (las propias) y "Editar proformas de otros vendedores" (las de otros).
- **Datos existentes:** una migración pasa las aprobadas a Emitida (emitida por quien la
  aprobó) y las que estaban por aprobar o rechazadas a Borrador. El motivo de rechazo deja
  de guardarse en la proforma; los rechazos anteriores siguen en la auditoría.
- **Pedido:** documento nuevo que se aprueba cuando el cliente acepta o paga. Va unido al
  stock y a la facturación, así que se construye en el paso 4 o 5, con sus preguntas
  (quién lo aprueba y cómo se registra el pago).
- El agente de WhatsApp sigue sin enviar nada sin revisión humana.
