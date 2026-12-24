-- Paso 4e: fraccionamiento (envases de una presentación armados con un lote).
-- Ver docs/decisiones/0013-inventario-y-compras.md.

-- AlterTable
ALTER TABLE "lotiva"."movimientos" ADD COLUMN     "fraccionamiento_id" UUID;

-- CreateTable
CREATE TABLE "lotiva"."fraccionamientos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "almacen_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "lote_id" UUID NOT NULL,
    "presentacion" TEXT NOT NULL,
    "envases" INTEGER NOT NULL,
    "contenido" DECIMAL(18,6) NOT NULL,
    "merma" DECIMAL(18,6) NOT NULL,
    "stock_antes" DECIMAL(18,6) NOT NULL,
    "stock_despues" DECIMAL(18,6) NOT NULL,
    "costo_unitario" DECIMAL(16,4) NOT NULL,
    "costo_merma" DECIMAL(16,2) NOT NULL,
    "nota" TEXT,
    "id_solicitud" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fraccionamientos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "fraccionamientos_empresa_id_fecha_idx" ON "lotiva"."fraccionamientos"("empresa_id", "fecha" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "fraccionamientos_empresa_id_correlativo_key" ON "lotiva"."fraccionamientos"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "fraccionamientos_empresa_id_id_solicitud_key" ON "lotiva"."fraccionamientos"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "fraccionamientos_empresa_id_id_key" ON "lotiva"."fraccionamientos"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_fraccionamiento_id_fkey" FOREIGN KEY ("empresa_id", "fraccionamiento_id") REFERENCES "lotiva"."fraccionamientos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."fraccionamientos" ADD CONSTRAINT "fraccionamientos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."fraccionamientos" ADD CONSTRAINT "fraccionamientos_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."fraccionamientos" ADD CONSTRAINT "fraccionamientos_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."fraccionamientos" ADD CONSTRAINT "fraccionamientos_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."fraccionamientos" ADD CONSTRAINT "fraccionamientos_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Reglas que la base también hace cumplir ----------------------------------------

-- Tipo de movimiento nuevo: la merma del fraccionamiento, ligada a su documento.
ALTER TABLE "lotiva"."movimientos"
  DROP CONSTRAINT "movimientos_tipo",
  ADD CONSTRAINT "movimientos_tipo" CHECK ("tipo" IN (
    'ingreso_compra', 'anulacion_compra',
    'inventario_inicial', 'ajuste_entrada', 'ajuste_salida', 'merma',
    'transferencia_salida', 'transferencia_entrada', 'fraccionamiento_merma')),
  ADD CONSTRAINT "movimientos_fraccionamiento"
    CHECK (("tipo" = 'fraccionamiento_merma') = ("fraccionamiento_id" IS NOT NULL)),
  DROP CONSTRAINT "movimientos_sentido",
  ADD CONSTRAINT "movimientos_sentido" CHECK (
    ("tipo" IN ('ingreso_compra', 'inventario_inicial', 'ajuste_entrada', 'transferencia_entrada')
      AND "cantidad" > 0)
    OR ("tipo" IN ('anulacion_compra', 'ajuste_salida', 'merma', 'transferencia_salida',
                   'fraccionamiento_merma')
      AND "cantidad" < 0));

-- Las cuentas cuadran: solo sale la merma, y envases más merma caben en el lote.
ALTER TABLE "lotiva"."fraccionamientos"
  ADD CONSTRAINT "fraccionamientos_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "fraccionamientos_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "fraccionamientos_envases" CHECK ("envases" BETWEEN 1 AND 1000000),
  ADD CONSTRAINT "fraccionamientos_cantidades" CHECK (
    "contenido" > 0 AND "merma" >= 0 AND "stock_despues" >= 0
    AND "stock_despues" = "stock_antes" - "merma"
    AND "contenido" * "envases" + "merma" <= "stock_antes"),
  ADD CONSTRAINT "fraccionamientos_costos" CHECK ("costo_unitario" >= 0 AND "costo_merma" >= 0),
  ADD CONSTRAINT "fraccionamientos_nota" CHECK (char_length("nota") BETWEEN 1 AND 300);

-- Acceso de la API, siempre dentro de su empresa ----------------------------------
ALTER TABLE "lotiva"."fraccionamientos" ENABLE ROW LEVEL SECURITY;

-- No se editan ni se borran: un error se corrige con un ajuste.
GRANT SELECT, INSERT ON "lotiva"."fraccionamientos" TO lotiva_api;
CREATE POLICY fraccionamientos_empresa ON "lotiva"."fraccionamientos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
