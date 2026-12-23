# 0012 — Precios y cotizaciones (paso 3)

Fecha: 2026-12-23

El usuario delegó estas decisiones mientras no estaba disponible. Son las opciones
recomendadas en las preguntas del paso 3 y se pueden cambiar cuando las revise.
Las que dependen del contador están marcadas.

## Precios

1. **Precio de referencia de un cliente:** el de la última cotización **aprobada** que
   tenga ese insumo para ese cliente (en la misma presentación o unidad).
2. **Si nunca se le cotizó:** se propone el **precio de lista** del producto. Si no hay,
   el vendedor lo escribe.
3. **Precio por presentación** (por ejemplo, Balde 20 kg) **o por unidad base** del
   producto (por ejemplo, por kg, para cantidades libres). Sin escalas por cantidad.
4. **No vence:** se muestra la fecha de la última cotización para que el vendedor decida.

## Cotizaciones

5. **Monedas:** soles (PEN) y dólares (USD). Cada cotización usa una sola. Si es en
   dólares, se guarda el tipo de cambio escrito por el vendedor (hasta 3 decimales), solo
   como dato informativo: los precios no se convierten.
6. **IGV:** los precios se escriben **sin IGV**. La cotización muestra subtotal, IGV y
   total. La tasa es un dato de cada empresa, con **18 %** por defecto
   (**confirmar con el contador**, igual que si algún insumo está exonerado).
7. **Vigencia:** 15 días por defecto, configurable por empresa y editable en cada
   cotización.
8. **Descuento por línea, en porcentaje** (0 a 100, hasta 2 decimales).
9. **Redondeo:** precios unitarios con hasta 4 decimales; importes y totales con 2,
   redondeando la mitad hacia arriba (0.005 → 0.01).
10. **Numeración:** COT-00001, correlativa por empresa.
11. **Editar una aprobada:** vuelve a "Por aprobar" y la auditoría guarda qué cambió.
12. **Insumo no registrado:** no se puede cotizar. Se registra primero, desde la misma
    pantalla.
13. **Stock:** no se revisa hasta el paso 4 (inventario).
14. **Aprobación:** Encargado y Administrador. Nadie aprueba sus propias cotizaciones.
15. **Estados:** Borrador → Por aprobar → Aprobada → Enviada → Aceptada / Rechazada /
    Vencida. Se puede anular con motivo; no se borra.
16. **PDF:** logo y datos de la empresa, datos del cliente, líneas (código, descripción,
    presentación, cantidad, precio, descuento, importe), subtotal, IGV, total, vigencia,
    condiciones de pago y vendedor.
17. **Condiciones de pago:** lista por empresa, con opción de escribir otra.

## Cálculo

- Cantidad de la línea: número de presentaciones, o cantidad en cualquier unidad
  compatible, que se convierte a la unidad base antes de multiplicar.
- Importe de la línea = cantidad × precio × (1 − descuento / 100), redondeado a 2.
- Subtotal = suma de los importes.
- IGV = subtotal × tasa / 100, redondeado a 2.
- Total = subtotal + IGV.
- Todo con enteros grandes sobre el texto, sin `number` de JavaScript. El cálculo vive en
  `packages/shared` para que la pantalla y la API usen exactamente el mismo.

## Ejemplos (son pruebas; pendientes de revisión del usuario)

| Caso                                    | Resultado                                   |
| --------------------------------------- | ------------------------------------------- |
| 3 baldes × 250.50                       | 751.50                                      |
| 70 g de un producto por kg, a 120 el kg | 8.40                                        |
| 7 × 12.3456                             | 86.42 (86.4192 redondeado)                  |
| 10 × 15.00 con 12.5 % de descuento      | 131.25                                      |
| 1 × 10.005                              | 10.01 (la mitad sube)                       |
| 1 × 10.0049                             | 10.00                                       |
| Subtotal 759.90 con IGV 18 %            | IGV 136.78 (136.782), total 896.68          |
| Subtotal 0.25 con IGV 18 %              | IGV 0.05 (0.045, la mitad sube), total 0.30 |
| 2 × 50.00 con 100 % de descuento        | 0.00                                        |

## Tareas

- 3a: estas decisiones y el cálculo, con pruebas.
- 3b: configuración de cotizaciones por empresa (IGV, vigencia, condiciones de pago).
- 3c: precio de lista por presentación y por unidad base.
- 3d: crear y editar cotizaciones, con el precio de referencia.
- 3e: aprobar, estados y anular.
- 3f: PDF.
