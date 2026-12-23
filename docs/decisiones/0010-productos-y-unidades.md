# 0010 — Productos y unidades (paso 2, tarea 2b)

Fecha: 2026-12-23

## Decisión

- **Unidades fijas:** g, kg, ml, L y unidad. Cada producto tiene una **unidad base**.
- **Cantidad libre:** un producto se puede vender en cualquier cantidad de una unidad del
  mismo tipo (peso con peso, volumen con volumen). Las conversiones son fijas:
  1 kg = 1000 g y 1 L = 1000 ml. **Peso y volumen no se mezclan**, porque eso necesitaría la
  densidad de cada insumo. La unidad "unidad" solo acepta cantidades enteras.
- **Cálculo exacto:** las conversiones se hacen con enteros grandes sobre el texto, sin
  `number` de JavaScript ni redondeo. Las cantidades se guardan como `Decimal(18, 6)`
  (hasta 12 enteros y 6 decimales) y viajan como texto. Se acepta coma o punto decimal.
- **Presentaciones opcionales:** envases fijos con nombre, cantidad y unidad (por ejemplo,
  "Balde 20 kg"). La pantalla muestra su equivalente en la unidad base. Por ahora se
  reemplazan al editar el producto; cuando las cotizaciones las usen (paso 3), dejarán de
  borrarse.
- **Código automático:** P-00001, P-00002… por empresa. El número se toma de la tabla
  `numeraciones` en la misma transacción que crea el producto: dos altas simultáneas no
  reciben el mismo número, y si un alta falla el número no se pierde. El código no se puede
  cambiar.
- **Categorías:** cada empresa define las suyas; el nombre no se repite (sin importar
  mayúsculas). No se borran: se desactivan, y una categoría desactivada ya no se puede
  asignar.
- **No se borran productos:** se desactivan, con confirmación.
- **Auditoría:** alta, cambios (solo los campos que cambiaron) y desactivación.
- **Permisos** (tabla aprobada): todos ven productos y categorías; Administrador y Encargado
  los crean y editan. La migración agrega estos permisos a los roles que ya existían.
- **Aislamiento:** RLS en `numeraciones`, `categorias`, `productos` y `presentaciones`.

## Ejemplos aprobados (son pruebas)

| Caso                       | Resultado     |
| -------------------------- | ------------- |
| 70 g en un producto en kg  | 0.07 kg       |
| 1 g en un producto en kg   | 0.001 kg      |
| Balde de 20 kg             | 20000 g       |
| 250 ml en un producto en L | 0.25 L        |
| 5 ml en un producto en kg  | No se permite |
| 2.5 unidad                 | No se permite |
