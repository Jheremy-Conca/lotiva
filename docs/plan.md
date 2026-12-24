# Plan de Lotiva

Revisión del 24/12/2026: código en `main` (PR 1 a 32), `docs/decisiones/` (0001 a 0016), el
paso 5b y las etapas 3a y 3b terminadas. Se actualiza al terminar cada etapa.

## 1. Estado de los módulos

| Módulo                   | Estado                | Qué hay                                                                                                                                                                           |
| ------------------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base                     | Funciona              | Monorepo, CI, login, invitaciones, usuarios, roles y permisos editables, auditoría, datos y logo de la empresa                                                                    |
| Clientes                 | Funciona              | RUC o DNI, contactos, vendedor asignado, importación desde Excel                                                                                                                  |
| Productos                | Funciona              | Unidades, presentaciones, categorías, código automático, precio de lista, importación desde Excel                                                                                 |
| Proformas                | Funciona              | Crear, editar, emitir sin aprobación, anular, PDF, precio de referencia por cliente                                                                                               |
| Inventario y compras     | Funciona (confirmado) | Almacenes, proveedores, órdenes de compra, recepciones con lote y vencimiento, ajustes, transferencias, fraccionamiento, stock, lotes por vencer, kardex, costo promedio en soles |
| Pedidos (5a)             | Funciona              | Crear desde la proforma, aprobar (reserva stock) y anular con motivo. En `main`; falta que el usuario lo confirme a mano                                                          |
| Solicitudes (3a)         | Funciona              | Bandeja por vendedor con próxima acción, duplicar proforma, stock a la vista, mensaje para WhatsApp. El usuario lo probó a mano el 24/12/2026 y confirmó que funciona             |
| Avisos y descuentos (3b) | Funciona              | Descuento por línea con motivo, tope de la empresa con aprobación, avisos de clientes sin atender y proformas sin respuesta. PR abierto; falta que el usuario lo confirme a mano  |
| Despacho (5b)            | Funciona (confirmado) | En dos pasos (preparado y despachado); por lotes, primero el que vence antes; parcial; lote vencido no sale; kardex; opción de vencimiento obligatorio. En `main` (PR 31)         |
| Worker                   | A medias              | Solo se conecta a pg-boss; todavía no procesa tareas                                                                                                                              |
| Comprobantes, guías      | Faltan                | Plan aprobado (5c a 5g)                                                                                                                                                           |
| Alta de empresas         | Falta                 | Hoy las empresas se crean por script                                                                                                                                              |
| Producción               | Falta                 | Sin Sentry, sin despliegue en Render, sin backups probados                                                                                                                        |
| Agente de WhatsApp       | Falta                 | No desarrollar todavía                                                                                                                                                            |

## 2. Comparación con la base pedida

| Tema              | Hoy                                                       | Falta                                                                   |
| ----------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| Facturas          | Nada                                                      | Emitir desde el pedido, series, PDF, envío por el PSE                   |
| Boletas           | Nada                                                      | Igual que la factura, para DNI o sin documento                          |
| Notas de crédito  | Nada                                                      | Anular o corregir; la devolución vuelve al lote                         |
| Notas de venta    | Nada                                                      | Decidir si se usan (ver preguntas)                                      |
| Guías de remisión | Nada                                                      | Desde el despacho, con los datos del traslado                           |
| Inventario        | Completo; reserva por pedido y salida por despacho        | Nada pedido por ahora                                                   |
| Compras           | Órdenes, recepción parcial, anulación, compras en dólares | Nada pedido por ahora                                                   |
| Productos         | Completo                                                  | Etiquetas (pendiente de definir)                                        |
| Clientes          | Completo                                                  | Condiciones de crédito, si se usan                                      |
| Usuarios          | Completo                                                  | Nada                                                                    |
| Multiempresa      | Varias empresas por persona, RLS, aislamiento probado     | Alta y configuración propia (paso 7)                                    |
| Sucursales        | Solo almacenes                                            | Establecimientos con dirección y series, si la empresa tiene más de uno |
| Impresión         | PDF de la proforma                                        | PDF de comprobantes y guías; formato A4 o ticket                        |
| Reportes          | Stock, lotes por vencer, kardex                           | Ventas, márgenes, compras, exportar a Excel                             |

## 3. Etapas, en orden de prioridad

Toda etapa termina cuando, además de lo propio:

- pasan typecheck, lint, pruebas y build;
- las migraciones funcionan desde una base vacía;
- los permisos y el aislamiento entre empresas están probados;
- el usuario la probó a mano y confirmó que funciona.

1. **5a Pedidos.** Crear desde la proforma, aprobar (reserva stock) y anular con motivo.
   Terminada: el ejemplo 3 pasa en pruebas y en pantalla; PR abierto con pasos para probarlo.
2. **5b Despacho.** En dos pasos: preparado (lotes elegidos, sigue reservado, se corrige o se
   anula) y despachado (sale del stock, va al kardex). Propone primero el lote que vence antes,
   editable; permite despacho parcial. Lote y vencimiento obligatorios como opción de la empresa.
   Terminada: pasa el ejemplo 4; un lote vencido no sale; dos despachos a la vez no dejan
   stock negativo; cada salida aparece en el kardex.
   Estado: terminada (PR 31, decisión 0014, sección 5b). El usuario la probó a mano el
   24/12/2026 con el ejemplo 4 y confirmó que funciona.
3. **Ventas rápidas y seguimiento.** Dividida en dos (decisión 0015).
   - **3a Solicitudes y seguimiento.** Bandeja por vendedor: por seguir hoy, por cotizar,
     enviadas, ganadas y perdidas con motivo. Registrar una solicitud en segundos (cliente y
     mensaje), con próxima acción y fecha. Duplicar una proforma con el último precio del
     cliente y el stock a la vista. Mensaje listo para copiar en WhatsApp (sin agente).
     Terminada: una solicitud se registra solo con cliente y mensaje; ninguna abierta queda
     sin próxima fecha; las atrasadas salen primero; duplicar no cambia la original; cada
     vendedor ve solo lo que sus permisos permiten; se usa cómodo desde el celular.
     Estado: terminada (PR 32: typecheck, lint, build, 352 de integración y 51 de navegador,
     incluida la de celular). El usuario la probó a mano el 24/12/2026 y confirmó que funciona.
   - **3b Avisos y descuentos.** Avisos de clientes sin atender y de proformas sin respuesta.
     Descuento por línea con motivo y auditoría; sobre el tope de la empresa, pide aprobación.
     Terminada: los avisos salen en la fecha correcta; un descuento sobre el tope no se emite
     sin aprobación.
     Estado: programada (decisión 0016; typecheck, lint, build, 382 de integración y 55 de
     navegador, incluida la de celular). PR abierto, sin fusionar; falta que el usuario la
     pruebe a mano.

4. **Ambiente de prueba.** Render (web, api y worker), datos ficticios, Sentry sin datos
   personales, backup con restauración probada.
   Terminada: el usuario prueba desde su navegador sin instalar nada; una restauración real
   funcionó.
5. **5c Series.** Obligatorias, un solo local, configurables por empresa. Ya no la bloquea el
   contador. Valores iniciales de prueba, desde el número 1: factura F100, boleta B100, nota de
   crédito de factura FC01, nota de crédito de boleta BC01, guía T100.
   Terminada: no se emite sin serie; la numeración es única por empresa y serie.
6. **Elegir el PSE.** Lo contrata la empresa; hay un candidato, sin decidir.
   Terminada: proveedor elegido y credenciales del ambiente de pruebas listas.
7. **5d Factura y boleta.** Una por entrega, desde el despacho preparado (antes de que salga
   la mercadería), en la moneda de la venta (soles o dólares), con IGV normal; contado por
   defecto o crédito a 15 o 30 días
   (más de 30 pide aprobación); PDF. Nota de venta: PDF interno del pedido, sin valor tributario.
   Terminada: pasan los ejemplos 1 y 2; la numeración no salta ni se repite; guarda copia de
   cliente, precios e IGV; no da crédito nuevo sobre el límite ni con deuda vencida.
8. **5e Envío al PSE (simulado).** Interfaz propia, worker con reintentos, estado, XML y CDR.
   Terminada: pasa el ejemplo 6; un error del PSE queda visible y se puede reintentar.
9. **5f Nota de crédito.** Anulación y devolución.
   Terminada: pasa el ejemplo 5; la devolución vuelve al lote y al kardex.
10. **Cuentas por cobrar simple.** Pagos parciales y deudas vencidas por cliente.
    Terminada: el saldo cuadra con comprobantes, notas y pagos; la deuda vencida bloquea crédito.
11. **5g Guía de remisión.** Desde el despacho; transporte propio, con vehículo y conductor.
    Terminada: la guía lleva lo despachado, sus lotes, el vehículo y el conductor.
12. **PSE real.** Terminada: los comprobantes se aceptan en el ambiente de pruebas del PSE.
13. **Reportes.** Proformas sin respuesta; ventas por vendedor, cliente y producto; margen;
    deudas vencidas; lotes por vencer; productos sin movimiento. Con exportación a Excel.
    Terminada: los totales cuadran con los documentos en las pruebas.
14. **Puesta en producción.** Bases separadas, backup probado, revisión de permisos, kardex y
    facturación por un programador con experiencia.
15. **Paso 6: agente de WhatsApp.** Piloto con un vendedor.
16. **Paso 7: venta a otras empresas.** Alta de empresas y configuración propia.

## 4. Reglas de la primera empresa

Van como configuración de la empresa, nunca fijas en el código; otra empresa puede tener otras.

| Regla                                                                            | Dónde se aplica          |
| -------------------------------------------------------------------------------- | ------------------------ |
| Todos los productos con lote y vencimiento                                       | 5b: Empresa → Inventario |
| Proformas en dólares, precios sin IGV e IGV aparte                               | Ya existe                |
| Contado por defecto; crédito a 15 o 30 días; más de 30 pide aprobación           | 5d                       |
| Límite de crédito por cliente; deuda vencida bloquea crédito nuevo               | 5d y cuentas por cobrar  |
| Descuento y anulación por el vendedor, con motivo y auditoría; tope configurable | 3b: Empresa → Ventas     |
| Nota de venta: documento interno del pedido                                      | 5d                       |

La empresa indica que vende con IGV normal y sin detracción, percepción, exonerados, inafectos
ni insumos fiscalizados. El contador lo confirma antes de producción; ya no bloquea la 5c.

## 5. Respuestas provisionales (por confirmar)

| Tema                                            | Provisional                                 | Se aplica en |
| ----------------------------------------------- | ------------------------------------------- | ------------ |
| Factura antes de despachar, con pago adelantado | Por confirmar; no se programa todavía       | 5d           |
| Impresión                                       | A4                                          | 5d y 5g      |
| Unidades y presentaciones                       | Las que ya existen                          | —            |
| Quién aprueba y despacha                        | Encargado aprueba pedidos; Almacén despacha | 5a y 5b      |

Confirmado por el usuario (decisión 0014): una factura por entrega, desde el despacho preparado,
en la moneda de la venta; IGV normal; series iniciales de prueba. Con el contador, antes de
producción: que no hay detracción, percepción, exonerados, inafectos ni insumos fiscalizados,
y la tasa y el redondeo del IGV.

## 6. Ideas a futuro (no programar todavía)

No se programan ni se deja código preparado para ellas.

- Etiquetas de lote, con su impresora.
- Cuentas por pagar a proveedores.
- Precio por cantidad o por presentación; precios con vencimiento.
- Stock mínimo y compra sugerida.
- Conteo cíclico de inventario.
- Lector de códigos de barras.
- Tablero con indicadores.
- Integración con bancos o pasarelas de pago.
- Uso sin conexión desde el celular.
