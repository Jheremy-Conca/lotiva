-- Paso 4d: ajustes de stock (inventario inicial, entradas, salidas y merma).
-- Ver docs/decisiones/0013-inventario-y-compras.md.

-- AlterTable
ALTER TABLE "lotiva"."movimientos" ADD COLUMN     "ajuste_id" UUID;

-- CreateTable
CREATE TABLE "lotiva"."ajustes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "almacen_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "motivo" TEXT NOT NULL,
    "costo_total" DECIMAL(16,2) NOT NULL,
    "id_solicitud" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ajustes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."ajuste_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "ajuste_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "lote_id" UUID NOT NULL,
    "costo_unitario" DECIMAL(16,4) NOT NULL,
    "costo_total" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "ajuste_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ajustes_empresa_id_fecha_idx" ON "lotiva"."ajustes"("empresa_id", "fecha" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ajustes_empresa_id_correlativo_key" ON "lotiva"."ajustes"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "ajustes_empresa_id_id_solicitud_key" ON "lotiva"."ajustes"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "ajustes_empresa_id_id_key" ON "lotiva"."ajustes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ajuste_lineas_ajuste_id_orden_key" ON "lotiva"."ajuste_lineas"("ajuste_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_ajuste_id_fkey" FOREIGN KEY ("empresa_id", "ajuste_id") REFERENCES "lotiva"."ajustes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajustes" ADD CONSTRAINT "ajustes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajustes" ADD CONSTRAINT "ajustes_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajustes" ADD CONSTRAINT "ajustes_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajuste_lineas" ADD CONSTRAINT "ajuste_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajuste_lineas" ADD CONSTRAINT "ajuste_lineas_empresa_id_ajuste_id_fkey" FOREIGN KEY ("empresa_id", "ajuste_id") REFERENCES "lotiva"."ajustes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajuste_lineas" ADD CONSTRAINT "ajuste_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."ajuste_lineas" ADD CONSTRAINT "ajuste_lineas_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que la base también hace cumplir ----------------------------------------

-- Tipos de movimiento nuevos: cada uno ligado a su ajuste.
ALTER TABLE "lotiva"."movimientos"
  DROP CONSTRAINT "movimientos_tipo",
  ADD CONSTRAINT "movimientos_tipo" CHECK ("tipo" IN (
    'ingreso_compra', 'anulacion_compra',
    'inventario_inicial', 'ajuste_entrada', 'ajuste_salida', 'merma')),
  ADD CONSTRAINT "movimientos_ajuste"
    CHECK (("tipo" IN ('inventario_inicial', 'ajuste_entrada', 'ajuste_salida', 'merma'))
           = ("ajuste_id" IS NOT NULL)),
  -- Las entradas suman y las salidas restan.
  ADD CONSTRAINT "movimientos_sentido" CHECK (
    ("tipo" IN ('ingreso_compra', 'inventario_inicial', 'ajuste_entrada') AND "cantidad" > 0)
    OR ("tipo" IN ('anulacion_compra', 'ajuste_salida', 'merma') AND "cantidad" < 0));

ALTER TABLE "lotiva"."ajustes"
  ADD CONSTRAINT "ajustes_tipo"
    CHECK ("tipo" IN ('inventario_inicial', 'entrada', 'salida', 'merma')),
  ADD CONSTRAINT "ajustes_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "ajustes_motivo" CHECK (char_length("motivo") BETWEEN 3 AND 300),
  ADD CONSTRAINT "ajustes_costo" CHECK ("costo_total" >= 0);
ALTER TABLE "lotiva"."ajuste_lineas"
  ADD CONSTRAINT "ajuste_lineas_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "ajuste_lineas_cantidad" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "ajuste_lineas_costos" CHECK ("costo_unitario" >= 0 AND "costo_total" >= 0);

-- Acceso de la API, siempre dentro de su empresa ----------------------------------
ALTER TABLE "lotiva"."ajustes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."ajuste_lineas" ENABLE ROW LEVEL SECURITY;

-- No se editan ni se borran: un error se corrige con otro ajuste.
GRANT SELECT, INSERT ON "lotiva"."ajustes" TO lotiva_api;
CREATE POLICY ajustes_empresa ON "lotiva"."ajustes" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
GRANT SELECT, INSERT ON "lotiva"."ajuste_lineas" TO lotiva_api;
CREATE POLICY ajuste_lineas_empresa ON "lotiva"."ajuste_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
