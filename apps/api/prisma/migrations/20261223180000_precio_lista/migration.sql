-- Precio de lista por producto (paso 3c): valor unitario sin IGV por la unidad base,
-- con su moneda. Se propone en una proforma cuando al cliente nunca se le cotizó.
ALTER TABLE "lotiva"."productos"
  ADD COLUMN "precio_lista" DECIMAL(16,4),
  ADD COLUMN "moneda_precio_lista" TEXT;

ALTER TABLE "lotiva"."productos"
  ADD CONSTRAINT "productos_precio_lista_completo"
    CHECK (("precio_lista" IS NULL) = ("moneda_precio_lista" IS NULL)),
  ADD CONSTRAINT "productos_precio_lista_positivo" CHECK ("precio_lista" > 0),
  ADD CONSTRAINT "productos_moneda_precio_lista"
    CHECK ("moneda_precio_lista" IN ('PEN', 'USD'));

GRANT UPDATE (precio_lista, moneda_precio_lista) ON "lotiva"."productos" TO lotiva_api;
