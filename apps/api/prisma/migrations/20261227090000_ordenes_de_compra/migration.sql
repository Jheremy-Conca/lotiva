-- CreateTable
CREATE TABLE "lotiva"."ordenes_compra" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "proveedor_id" UUID NOT NULL,
    "proveedor_tipo_documento" TEXT NOT NULL,
    "proveedor_numero_documento" TEXT NOT NULL,
    "proveedor_nombre" TEXT NOT NULL,
    "almacen_id" UUID NOT NULL,
    "moneda" TEXT NOT NULL,
    "tipo_cambio" DECIMAL(7,3),
    "fecha" DATE NOT NULL,
    "fecha_entrega" DATE,
    "condicion_pago" TEXT,
    "notas" TEXT,
    "tasa_igv" DECIMAL(5,2) NOT NULL,
    "gravado" DECIMAL(16,2) NOT NULL,
    "igv" DECIMAL(16,2) NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "creada_por_id" UUID NOT NULL,
    "emitida_por_id" UUID,
    "emitida_en" TIMESTAMPTZ(3),
    "anulada_por_id" UUID,
    "anulada_en" TIMESTAMPTZ(3),
    "motivo_anulacion" TEXT,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ordenes_compra_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."orden_compra_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "orden_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad_producto" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "precio" DECIMAL(16,4) NOT NULL,
    "importe" DECIMAL(16,2) NOT NULL,
    "cantidad_recibida" DECIMAL(18,6) NOT NULL DEFAULT 0,

    CONSTRAINT "orden_compra_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ordenes_compra_empresa_id_fecha_idx" ON "lotiva"."ordenes_compra"("empresa_id", "fecha" DESC);

-- CreateIndex
CREATE INDEX "ordenes_compra_empresa_id_proveedor_id_idx" ON "lotiva"."ordenes_compra"("empresa_id", "proveedor_id");

-- CreateIndex
CREATE UNIQUE INDEX "ordenes_compra_empresa_id_correlativo_key" ON "lotiva"."ordenes_compra"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "ordenes_compra_empresa_id_id_key" ON "lotiva"."ordenes_compra"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "orden_compra_lineas_empresa_id_producto_id_idx" ON "lotiva"."orden_compra_lineas"("empresa_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "orden_compra_lineas_orden_id_orden_key" ON "lotiva"."orden_compra_lineas"("orden_id", "orden");

-- CreateIndex
CREATE UNIQUE INDEX "orden_compra_lineas_empresa_id_id_key" ON "lotiva"."orden_compra_lineas"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_empresa_id_proveedor_id_fkey" FOREIGN KEY ("empresa_id", "proveedor_id") REFERENCES "lotiva"."proveedores"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_creada_por_id_fkey" FOREIGN KEY ("creada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_emitida_por_id_fkey" FOREIGN KEY ("emitida_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ordenes_compra" ADD CONSTRAINT "ordenes_compra_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."orden_compra_lineas" ADD CONSTRAINT "orden_compra_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."orden_compra_lineas" ADD CONSTRAINT "orden_compra_lineas_empresa_id_orden_id_fkey" FOREIGN KEY ("empresa_id", "orden_id") REFERENCES "lotiva"."ordenes_compra"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."orden_compra_lineas" ADD CONSTRAINT "orden_compra_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que la base también hace cumplir ----------------------------------------

ALTER TABLE "lotiva"."ordenes_compra"
  ADD CONSTRAINT "ordenes_compra_estado"
    CHECK ("estado" IN ('borrador', 'emitida', 'recibida_parcial', 'recibida', 'anulada')),
  ADD CONSTRAINT "ordenes_compra_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "ordenes_compra_moneda" CHECK ("moneda" IN ('PEN', 'USD')),
  ADD CONSTRAINT "ordenes_compra_tipo_cambio"
    CHECK (("moneda" = 'USD' AND "tipo_cambio" > 0) OR ("moneda" = 'PEN' AND "tipo_cambio" IS NULL)),
  ADD CONSTRAINT "ordenes_compra_totales"
    CHECK ("gravado" >= 0 AND "igv" >= 0 AND "total" = "gravado" + "igv"),
  -- Emitida (o con algo recibido): tiene quién y cuándo. Borrador: no.
  ADD CONSTRAINT "ordenes_compra_emision" CHECK (
    ("emitida_por_id" IS NULL) = ("emitida_en" IS NULL)
    AND ("estado" NOT IN ('emitida', 'recibida_parcial', 'recibida') OR "emitida_por_id" IS NOT NULL)
    AND ("estado" <> 'borrador' OR "emitida_por_id" IS NULL)),
  ADD CONSTRAINT "ordenes_compra_textos" CHECK (
    char_length("motivo_anulacion") <= 300 AND char_length("notas") <= 1000
    AND char_length("condicion_pago") <= 100),
  ADD CONSTRAINT "ordenes_compra_anulacion"
    CHECK (("estado" = 'anulada') = ("anulada_por_id" IS NOT NULL AND "anulada_en" IS NOT NULL
                                    AND "motivo_anulacion" IS NOT NULL));

ALTER TABLE "lotiva"."orden_compra_lineas"
  ADD CONSTRAINT "orden_compra_lineas_unidades"
    CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')
           AND "unidad_producto" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "orden_compra_lineas_cantidad" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "orden_compra_lineas_precio" CHECK ("precio" > 0),
  ADD CONSTRAINT "orden_compra_lineas_importe" CHECK ("importe" >= 0),
  ADD CONSTRAINT "orden_compra_lineas_recibida"
    CHECK ("cantidad_recibida" >= 0 AND "cantidad_recibida" <= "cantidad");

-- Acceso de la API, siempre dentro de su empresa ----------------------------------

ALTER TABLE "lotiva"."ordenes_compra" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."orden_compra_lineas" ENABLE ROW LEVEL SECURITY;

-- No se borran: se anulan. Empresa, número, fecha y autor no cambian.
GRANT SELECT, INSERT ON "lotiva"."ordenes_compra" TO lotiva_api;
GRANT UPDATE (estado, proveedor_id, proveedor_tipo_documento, proveedor_numero_documento,
  proveedor_nombre, almacen_id, moneda, tipo_cambio, fecha_entrega, condicion_pago, notas,
  gravado, igv, total, emitida_por_id, emitida_en, anulada_por_id, anulada_en,
  motivo_anulacion, actualizado_en)
  ON "lotiva"."ordenes_compra" TO lotiva_api;
CREATE POLICY ordenes_compra_empresa ON "lotiva"."ordenes_compra" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Las líneas se reemplazan al editar una orden sin recepciones. La recepción suma lo recibido.
GRANT SELECT, INSERT, DELETE ON "lotiva"."orden_compra_lineas" TO lotiva_api;
GRANT UPDATE (cantidad_recibida) ON "lotiva"."orden_compra_lineas" TO lotiva_api;
CREATE POLICY orden_compra_lineas_empresa ON "lotiva"."orden_compra_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'ordenes_compra.ver'),
    ('encargado', 'ordenes_compra.editar'),
    ('encargado', 'ordenes_compra.anular')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
