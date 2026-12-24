# Plan de Lotiva

Revisión del 24/12/2026: código en `main` (PR 1 a 29), `docs/decisiones/` (0001 a 0013) y el
trabajo local del paso 5a. Se actualiza al terminar cada etapa.

## 1. Estado de los módulos

| Módulo                        | Estado                | Qué hay                                                                                                                                                                           |
| ----------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Base                          | Funciona              | Monorepo, CI, login, invitaciones, usuarios, roles y permisos editables, auditoría, datos y logo de la empresa                                                                    |
| Clientes                      | Funciona              | RUC o DNI, contactos, vendedor asignado, importación desde Excel                                                                                                                  |
| Productos                     | Funciona              | Unidades, presentaciones, categorías, código automático, precio de lista, importación desde Excel                                                                                 |
| Proformas                     | Funciona              | Crear, editar, emitir sin aprobación, anular, PDF, precio de referencia por cliente                                                                                               |
| Inventario y compras          | Funciona (confirmado) | Almacenes, proveedores, órdenes de compra, recepciones con lote y vencimiento, ajustes, transferencias, fraccionamiento, stock, lotes por vencer, kardex, costo promedio en soles |
| Pedidos (5a)                  | A medias              | API, reserva de stock y pruebas listas; pantallas escritas; falta la prueba de navegador y el PR. No está en `main`                                                               |
| Worker                        | A medias              | Solo se conecta a pg-boss; todavía no procesa tareas                                                                                                                              |
| Despacho, comprobantes, guías | Faltan                | Plan aprobado (5b a 5f)                                                                                                                                                           |
| Alta de empresas              | Falta                 | Hoy las empresas se crean por script                                                                                                                                              |
| Producción                    | Falta                 | Sin Sentry, sin despliegue en Render, sin backups probados                                                                                                                        |
| Agente de WhatsApp            | Falta                 | No desarrollar todavía                                                                                                                                                            |

## 2. Comparación con la base pedida

| Tema              | Hoy                                                       | Falta                                                                   |
| ----------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| Facturas          | Nada                                                      | Emitir desde el pedido, series, PDF, envío por el PSE                   |
| Boletas           | Nada                                                      | Igual que la factura, para DNI o sin documento                          |
| Notas de crédito  | Nada                                                      | Anular o corregir; la devolución vuelve al lote                         |
| Notas de venta    | Nada                                                      | Decidir si se usan (ver preguntas)                                      |
| Guías de remisión | Nada                                                      | Desde el despacho, con los datos del traslado                           |
| Inventario        | Completo; reserva por pedido en local                     | Salida por despacho (5b)                                                |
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

1. **5a Pedidos.** Terminar la prueba de navegador y abrir el PR.
   Terminada: el ejemplo 3 (reserva) pasa en pruebas y en pantalla; el usuario crea, aprueba
   y anula un pedido.
2. **5b Despacho.** Sale lo reservado, por lotes (primero en entrar, editable), parcial.
   Terminada: pasa el ejemplo 4; un lote vencido no sale; dos despachos a la vez no dejan
   stock negativo; cada salida aparece en el kardex.
3. **5c Establecimientos y series.** Solo si la empresa tiene más de un local (ver preguntas).
   Terminada: cada comprobante sale con la serie y la dirección de su local.
4. **5d Factura y boleta, sin envío.** Desde el pedido, contado o crédito con cuotas, PDF.
   Terminada: pasan los ejemplos 1 y 2; la numeración no salta ni se repite; guarda copia
   de los datos del cliente, los precios y el IGV.
5. **5e Envío al PSE (simulado).** Interfaz propia, worker con reintentos, estado, XML y CDR.
   Terminada: pasa el ejemplo 6 (reintento sin duplicar); un error del PSE queda visible y se
   puede reintentar.
6. **5f Nota de crédito.** Anulación y devolución.
   Terminada: pasa el ejemplo 5; la devolución vuelve al lote y al kardex.
7. **5g Guía de remisión.** Desde el despacho.
   Terminada: la guía lleva lo despachado, sus lotes y los datos del traslado.
8. **Nota de venta.** Solo si se confirma que se usa.
9. **PSE real.** Cuando se elija el proveedor.
   Terminada: los comprobantes de prueba se aceptan en el ambiente de pruebas del PSE.
10. **Reportes básicos.** Ventas por periodo, cliente, vendedor y producto, con exportación a Excel.
    Terminada: los totales cuadran con los comprobantes en las pruebas.
11. **Puesta en producción.**
    - Sentry sin datos personales.
    - Render (web, api y worker).
    - Bases separadas y backup con restauración probada.
    - Revisión de permisos, kardex y facturación por un programador con experiencia.

    Terminada: todo lo anterior hecho y documentado.

12. **Paso 6: agente de WhatsApp.** Piloto con un vendedor.
13. **Paso 7: venta a otras empresas.** Alta de empresas y configuración propia.

## 4. Ideas a futuro (no programar todavía)

No se programan ni se deja código preparado para ellas.

- Etiquetas de lote, con su impresora.
- Cuentas por cobrar y por pagar; límite de crédito por cliente.
- Precio por cantidad o por presentación; precios con vencimiento.
- Detracción y percepción automáticas, cuando el contador las confirme.
- Stock mínimo y compra sugerida.
- Conteo cíclico de inventario.
- Lector de códigos de barras.
- Tablero con indicadores.
- Integración con bancos o pasarelas de pago.
- Uso sin conexión desde el celular.
