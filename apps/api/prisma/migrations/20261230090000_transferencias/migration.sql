-- Paso 4d: transferencias de stock entre almacenes.
-- Ver docs/decisiones/0013-inventario-y-compras.md.
-- AlterTable
ALTER TABLE "lotiva"."movimientos" ADD COLUMN     "transferencia_id" UUID;

-- CreateTable
CREATE TABLE "lotiva"."transferencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "origen_id" UUID NOT NULL,
    "destino_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "nota" TEXT,
    "id_solicitud" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transferencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."transferencia_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "transferencia_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "lote_id" UUID NOT NULL,

    CONSTRAINT "transferencia_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transferencias_empresa_id_fecha_idx" ON "lotiva"."transferencias"("empresa_id", "fecha" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "transferencias_empresa_id_correlativo_key" ON "lotiva"."transferencias"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "transferencias_empresa_id_id_solicitud_key" ON "lotiva"."transferencias"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "transferencias_empresa_id_id_key" ON "lotiva"."transferencias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "transferencia_lineas_transferencia_id_orden_key" ON "lotiva"."transferencia_lineas"("transferencia_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_transferencia_id_fkey" FOREIGN KEY ("empresa_id", "transferencia_id") REFERENCES "lotiva"."transferencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencias" ADD CONSTRAINT "transferencias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencias" ADD CONSTRAINT "transferencias_empresa_id_origen_id_fkey" FOREIGN KEY ("empresa_id", "origen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencias" ADD CONSTRAINT "transferencias_empresa_id_destino_id_fkey" FOREIGN KEY ("empresa_id", "destino_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencias" ADD CONSTRAINT "transferencias_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencia_lineas" ADD CONSTRAINT "transferencia_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencia_lineas" ADD CONSTRAINT "transferencia_lineas_empresa_id_transferencia_id_fkey" FOREIGN KEY ("empresa_id", "transferencia_id") REFERENCES "lotiva"."transferencias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencia_lineas" ADD CONSTRAINT "transferencia_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."transferencia_lineas" ADD CONSTRAINT "transferencia_lineas_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Reglas que la base también hace cumplir ----------------------------------------

-- Tipos de movimiento nuevos: cada transferencia deja una salida y una entrada.
ALTER TABLE "lotiva"."movimientos"
  DROP CONSTRAINT "movimientos_tipo",
  ADD CONSTRAINT "movimientos_tipo" CHECK ("tipo" IN (
    'ingreso_compra', 'anulacion_compra',
    'inventario_inicial', 'ajuste_entrada', 'ajuste_salida', 'merma',
    'transferencia_salida', 'transferencia_entrada')),
  ADD CONSTRAINT "movimientos_transferencia"
    CHECK (("tipo" IN ('transferencia_salida', 'transferencia_entrada'))
           = ("transferencia_id" IS NOT NULL)),
  DROP CONSTRAINT "movimientos_sentido",
  ADD CONSTRAINT "movimientos_sentido" CHECK (
    ("tipo" IN ('ingreso_compra', 'inventario_inicial', 'ajuste_entrada', 'transferencia_entrada')
      AND "cantidad" > 0)
    OR ("tipo" IN ('anulacion_compra', 'ajuste_salida', 'merma', 'transferencia_salida')
      AND "cantidad" < 0));

ALTER TABLE "lotiva"."transferencias"
  ADD CONSTRAINT "transferencias_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "transferencias_almacenes" CHECK ("origen_id" <> "destino_id"),
  ADD CONSTRAINT "transferencias_nota" CHECK (char_length("nota") BETWEEN 1 AND 300);
ALTER TABLE "lotiva"."transferencia_lineas"
  ADD CONSTRAINT "transferencia_lineas_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "transferencia_lineas_cantidad" CHECK ("cantidad" > 0);

-- Acceso de la API, siempre dentro de su empresa ----------------------------------
ALTER TABLE "lotiva"."transferencias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."transferencia_lineas" ENABLE ROW LEVEL SECURITY;

-- No se editan ni se borran: un error se corrige con otra transferencia.
GRANT SELECT, INSERT ON "lotiva"."transferencias" TO lotiva_api;
CREATE POLICY transferencias_empresa ON "lotiva"."transferencias" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
GRANT SELECT, INSERT ON "lotiva"."transferencia_lineas" TO lotiva_api;
CREATE POLICY transferencia_lineas_empresa ON "lotiva"."transferencia_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
