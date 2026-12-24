# 0016 — Avisos y descuentos (etapa 3b de ventas rápidas)

Fecha: 2026-12-24

El usuario aprobó que la etapa 3b se planifique y programe sin esperar confirmación, con
estas reglas por defecto, configurables por empresa. Reemplaza el punto 10 de la decisión
0012 ("Sin descuentos").

## Opciones de ventas (Empresa → Ventas)

| Opción                               | Valor inicial | Límites                |
| ------------------------------------ | ------------- | ---------------------- |
| Tope de descuento del vendedor       | 5 %           | 0 a 100, dos decimales |
| Días para avisar cliente sin atender | 3             | 1 a 90                 |
| Días para avisar proforma sin resp.  | 3             | 1 a 90                 |

Se guardan en `configuracion_ventas` (una fila por empresa). Si la empresa no tiene fila, se
usan los valores iniciales. Cambiarlas pide `empresa.editar` y queda en la auditoría.

## Descuento por línea

- Porcentaje por línea, de 0 a 100 con dos decimales. Con descuento, el **motivo es
  obligatorio** (3 a 200 caracteres).
- Cálculo, siempre con decimales exactos (nunca `number`):
  - bruto = cantidad × precio, redondeado a 2 decimales
  - descuento = bruto × % ÷ 100, redondeado a 2 decimales (mitad hacia arriba)
  - importe = bruto − descuento; gravado = suma de importes; IGV sobre el gravado
- Ejemplos aprobados en las pruebas:
  - 7 × 12.3456 con 5 %: descuento 4.32, importe 82.10.
  - Con otra línea de 400 g × 2.80: gravado 1,202.10, IGV 216.38, total 1,418.48.
  - 10 × 12.25 con 1 %: descuento 1.23. Con 100 %: importe 0.
  - 10 kg × 100 con 10 %: descuento 100.00, gravado 900.00, IGV 162.00, total 1,062.00.
- Cada línea guarda **quién, cuándo, cuánto y por qué**: porcentaje, monto, motivo, usuario y
  momento. Si se edita la proforma sin cambiar el producto, el porcentaje ni el motivo, se
  conservan el autor y el momento originales.
- La proforma guarda el total de descuentos y el mayor porcentaje de sus líneas.
- El precio de referencia del cliente sigue siendo el precio unitario sin descuento.
- El PDF muestra "Dscto. X %: −monto" bajo la descripción y una fila DESCUENTOS en los totales.
- El pedido copia el porcentaje y el monto de cada línea.

## Aprobación sobre el tope

- Hasta el tope, el vendedor emite sin aprobación. Si alguna línea lo supera, **no se puede
  emitir** hasta que lo apruebe alguien con el permiso `proformas.aprobar_descuentos`
  (Encargado; el Administrador tiene todos los permisos).
- Nadie aprueba su propia proforma. Solo se aprueba un borrador, y con la versión que se vio
  (si otro la cambió, hay que volver a mirarla).
- Si después de aprobar se cambia una línea (moneda, producto, cantidad, precio o descuento),
  **la aprobación se pierde** y hay que aprobar otra vez. Duplicar una proforma copia el
  descuento, pero la copia necesita su propia aprobación.
- La aprobación queda en la proforma (quién y cuándo) y en la auditoría.
- Defensa en la base de datos: un disparador impide que una proforma salga de borrador con
  un descuento sobre el tope sin aprobación, y restricciones exigen que el importe cuadre con
  el descuento, que haya motivo y autor si hay descuento, y que el aprobador no sea el
  vendedor. Así el tope no se salta ni llamando a la API directamente.

## Avisos dentro de Lotiva

| Aviso                  | Cuándo sale                                                                                             | Quién lo ve                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Cliente sin atender    | Su solicitud sigue "por cotizar" N días (en hora de Lima) después de registrarla                        | El vendedor de la solicitud         |
| Proforma sin respuesta | Emitida o enviada hace N días, sin pedido, sin anular y con su solicitud (si tiene) sin ganar ni perder | El vendedor de la proforma          |
| Descuento por aprobar  | En cuanto un borrador de otro vendedor supera el tope sin aprobación                                    | Quien puede aprobar, salvo el autor |

- Se **calculan en cada consulta**, no se guardan: no se repiten y desaparecen solos al
  atender lo que los causó (cotizar, recibir respuesta, aprobar).
- Los dos primeros se pueden marcar con "Ya lo atendí" (el cliente respondió por otro medio).
  Solo se guarda esa marca, y ese aviso no vuelve a salir.
- Cada persona ve solo sus avisos, dentro de su empresa (filtro en la API y RLS).
- Campana con el número de pendientes en la cabecera y página `/avisos`, cómodas desde el
  celular. No se envían correos ni mensajes.
