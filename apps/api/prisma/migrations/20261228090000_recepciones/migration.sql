-- CreateTable
CREATE TABLE "lotiva"."lotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "vencimiento" DATE,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."existencias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "almacen_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "lote_id" UUID NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "ingresado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "existencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."costos_productos" (
    "empresa_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "costo_promedio" DECIMAL(16,4) NOT NULL,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "costos_productos_pkey" PRIMARY KEY ("empresa_id","producto_id")
);

-- CreateTable
CREATE TABLE "lotiva"."movimientos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "secuencia" BIGSERIAL NOT NULL,
    "empresa_id" UUID NOT NULL,
    "fecha" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tipo" TEXT NOT NULL,
    "almacen_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "lote_id" UUID NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "costo_unitario" DECIMAL(16,4) NOT NULL,
    "costo_total" DECIMAL(16,2) NOT NULL,
    "saldo_lote" DECIMAL(18,6) NOT NULL,
    "saldo_producto" DECIMAL(18,6) NOT NULL,
    "costo_promedio" DECIMAL(16,4) NOT NULL,
    "recepcion_id" UUID,
    "usuario_id" UUID NOT NULL,
    "motivo" TEXT,

    CONSTRAINT "movimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."recepciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'registrada',
    "orden_id" UUID NOT NULL,
    "proveedor_id" UUID NOT NULL,
    "proveedor_tipo_documento" TEXT NOT NULL,
    "proveedor_numero_documento" TEXT NOT NULL,
    "proveedor_nombre" TEXT NOT NULL,
    "almacen_id" UUID NOT NULL,
    "fecha" DATE NOT NULL,
    "factura" TEXT,
    "guia" TEXT,
    "moneda" TEXT NOT NULL,
    "tipo_cambio" DECIMAL(7,3),
    "notas" TEXT,
    "costo_total" DECIMAL(16,2) NOT NULL,
    "id_solicitud" UUID NOT NULL,
    "creada_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "anulada_por_id" UUID,
    "anulada_en" TIMESTAMPTZ(3),
    "motivo_anulacion" TEXT,

    CONSTRAINT "recepciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."recepcion_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "recepcion_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "linea_orden_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "precio" DECIMAL(16,4) NOT NULL,
    "unidad_producto" TEXT NOT NULL,
    "cantidad_base" DECIMAL(18,6) NOT NULL,
    "costo_unitario" DECIMAL(16,4) NOT NULL,
    "costo_total" DECIMAL(16,2) NOT NULL,
    "lote_id" UUID NOT NULL,

    CONSTRAINT "recepcion_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lotes_empresa_id_producto_id_codigo_key" ON "lotiva"."lotes"("empresa_id", "producto_id", "codigo");

-- CreateIndex
CREATE UNIQUE INDEX "lotes_empresa_id_id_key" ON "lotiva"."lotes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "existencias_empresa_id_producto_id_idx" ON "lotiva"."existencias"("empresa_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "existencias_empresa_id_almacen_id_lote_id_key" ON "lotiva"."existencias"("empresa_id", "almacen_id", "lote_id");

-- CreateIndex
CREATE INDEX "movimientos_empresa_id_producto_id_secuencia_idx" ON "lotiva"."movimientos"("empresa_id", "producto_id", "secuencia");

-- CreateIndex
CREATE INDEX "movimientos_empresa_id_lote_id_idx" ON "lotiva"."movimientos"("empresa_id", "lote_id");

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_secuencia_key" ON "lotiva"."movimientos"("secuencia");

-- CreateIndex
CREATE INDEX "recepciones_empresa_id_fecha_idx" ON "lotiva"."recepciones"("empresa_id", "fecha" DESC);

-- CreateIndex
CREATE INDEX "recepciones_empresa_id_orden_id_idx" ON "lotiva"."recepciones"("empresa_id", "orden_id");

-- CreateIndex
CREATE UNIQUE INDEX "recepciones_empresa_id_correlativo_key" ON "lotiva"."recepciones"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "recepciones_empresa_id_id_solicitud_key" ON "lotiva"."recepciones"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "recepciones_empresa_id_id_key" ON "lotiva"."recepciones"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "recepcion_lineas_empresa_id_linea_orden_id_idx" ON "lotiva"."recepcion_lineas"("empresa_id", "linea_orden_id");

-- CreateIndex
CREATE UNIQUE INDEX "recepcion_lineas_recepcion_id_orden_key" ON "lotiva"."recepcion_lineas"("recepcion_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."lotes" ADD CONSTRAINT "lotes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."lotes" ADD CONSTRAINT "lotes_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."existencias" ADD CONSTRAINT "existencias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."existencias" ADD CONSTRAINT "existencias_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."existencias" ADD CONSTRAINT "existencias_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."existencias" ADD CONSTRAINT "existencias_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."costos_productos" ADD CONSTRAINT "costos_productos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."costos_productos" ADD CONSTRAINT "costos_productos_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_recepcion_id_fkey" FOREIGN KEY ("empresa_id", "recepcion_id") REFERENCES "lotiva"."recepciones"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_empresa_id_orden_id_fkey" FOREIGN KEY ("empresa_id", "orden_id") REFERENCES "lotiva"."ordenes_compra"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_empresa_id_proveedor_id_fkey" FOREIGN KEY ("empresa_id", "proveedor_id") REFERENCES "lotiva"."proveedores"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_creada_por_id_fkey" FOREIGN KEY ("creada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepciones" ADD CONSTRAINT "recepciones_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepcion_lineas" ADD CONSTRAINT "recepcion_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepcion_lineas" ADD CONSTRAINT "recepcion_lineas_empresa_id_recepcion_id_fkey" FOREIGN KEY ("empresa_id", "recepcion_id") REFERENCES "lotiva"."recepciones"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepcion_lineas" ADD CONSTRAINT "recepcion_lineas_empresa_id_linea_orden_id_fkey" FOREIGN KEY ("empresa_id", "linea_orden_id") REFERENCES "lotiva"."orden_compra_lineas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepcion_lineas" ADD CONSTRAINT "recepcion_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."recepcion_lineas" ADD CONSTRAINT "recepcion_lineas_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Reglas que la base también hace cumplir ----------------------------------------

ALTER TABLE "lotiva"."lotes"
  ADD CONSTRAINT "lotes_codigo" CHECK (char_length("codigo") BETWEEN 1 AND 40);

-- El stock nunca queda negativo.
ALTER TABLE "lotiva"."existencias"
  ADD CONSTRAINT "existencias_cantidad" CHECK ("cantidad" >= 0);

ALTER TABLE "lotiva"."costos_productos"
  ADD CONSTRAINT "costos_productos_cantidad" CHECK ("cantidad" >= 0),
  ADD CONSTRAINT "costos_productos_costo" CHECK ("costo_promedio" >= 0);

-- Tipos de movimiento del kardex. Las tareas siguientes agregan los suyos.
ALTER TABLE "lotiva"."movimientos"
  ADD CONSTRAINT "movimientos_tipo" CHECK ("tipo" IN ('ingreso_compra', 'anulacion_compra')),
  ADD CONSTRAINT "movimientos_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "movimientos_cantidad" CHECK ("cantidad" <> 0),
  ADD CONSTRAINT "movimientos_costos" CHECK (
    "costo_unitario" >= 0 AND "costo_promedio" >= 0
    AND sign("costo_total") IN (0, sign("cantidad"))),
  ADD CONSTRAINT "movimientos_saldos" CHECK ("saldo_lote" >= 0 AND "saldo_producto" >= 0),
  ADD CONSTRAINT "movimientos_recepcion"
    CHECK ("tipo" NOT IN ('ingreso_compra', 'anulacion_compra') OR "recepcion_id" IS NOT NULL),
  ADD CONSTRAINT "movimientos_motivo" CHECK (char_length("motivo") <= 300);

ALTER TABLE "lotiva"."recepciones"
  ADD CONSTRAINT "recepciones_estado" CHECK ("estado" IN ('registrada', 'anulada')),
  ADD CONSTRAINT "recepciones_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "recepciones_moneda" CHECK ("moneda" IN ('PEN', 'USD')),
  ADD CONSTRAINT "recepciones_tipo_cambio"
    CHECK (("moneda" = 'USD' AND "tipo_cambio" > 0) OR ("moneda" = 'PEN' AND "tipo_cambio" IS NULL)),
  ADD CONSTRAINT "recepciones_documento" CHECK (
    ("factura" IS NOT NULL OR "guia" IS NOT NULL)
    AND char_length("factura") <= 30 AND char_length("guia") <= 30),
  ADD CONSTRAINT "recepciones_textos" CHECK (
    char_length("notas") <= 1000 AND char_length("motivo_anulacion") <= 300),
  ADD CONSTRAINT "recepciones_costo" CHECK ("costo_total" >= 0),
  ADD CONSTRAINT "recepciones_anulacion"
    CHECK (("estado" = 'anulada') = ("anulada_por_id" IS NOT NULL AND "anulada_en" IS NOT NULL
                                    AND "motivo_anulacion" IS NOT NULL));

ALTER TABLE "lotiva"."recepcion_lineas"
  ADD CONSTRAINT "recepcion_lineas_unidades"
    CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')
           AND "unidad_producto" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "recepcion_lineas_cantidades" CHECK ("cantidad" > 0 AND "cantidad_base" > 0),
  ADD CONSTRAINT "recepcion_lineas_costos"
    CHECK ("precio" > 0 AND "costo_unitario" >= 0 AND "costo_total" >= 0);

-- Acceso de la API, siempre dentro de su empresa ----------------------------------

ALTER TABLE "lotiva"."lotes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."existencias" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."costos_productos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."movimientos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."recepciones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."recepcion_lineas" ENABLE ROW LEVEL SECURITY;

-- Los lotes no cambian ni se borran.
GRANT SELECT, INSERT ON "lotiva"."lotes" TO lotiva_api;
CREATE POLICY lotes_empresa ON "lotiva"."lotes" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- El stock solo cambia de cantidad (siempre junto con un movimiento).
GRANT SELECT, INSERT ON "lotiva"."existencias" TO lotiva_api;
GRANT UPDATE (cantidad, actualizado_en) ON "lotiva"."existencias" TO lotiva_api;
CREATE POLICY existencias_empresa ON "lotiva"."existencias" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

GRANT SELECT, INSERT ON "lotiva"."costos_productos" TO lotiva_api;
GRANT UPDATE (cantidad, costo_promedio, actualizado_en) ON "lotiva"."costos_productos" TO lotiva_api;
CREATE POLICY costos_productos_empresa ON "lotiva"."costos_productos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Kardex inmutable: solo se agregan movimientos.
GRANT SELECT, INSERT ON "lotiva"."movimientos" TO lotiva_api;
GRANT USAGE ON SEQUENCE "lotiva"."movimientos_secuencia_seq" TO lotiva_api;
CREATE POLICY movimientos_empresa ON "lotiva"."movimientos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- No se borran: se anulan.
GRANT SELECT, INSERT ON "lotiva"."recepciones" TO lotiva_api;
GRANT UPDATE (estado, anulada_por_id, anulada_en, motivo_anulacion)
  ON "lotiva"."recepciones" TO lotiva_api;
CREATE POLICY recepciones_empresa ON "lotiva"."recepciones" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

GRANT SELECT, INSERT ON "lotiva"."recepcion_lineas" TO lotiva_api;
CREATE POLICY recepcion_lineas_empresa ON "lotiva"."recepcion_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'inventario.ver'),
    ('encargado', 'inventario.costos'),
    ('encargado', 'inventario.mover'),
    ('encargado', 'inventario.anular'),
    ('almacen', 'inventario.ver'),
    ('almacen', 'inventario.mover'),
    ('vendedor', 'inventario.ver'),
    ('solo_lectura', 'inventario.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
