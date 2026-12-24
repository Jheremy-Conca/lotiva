-- Paso 5b: despacho de pedidos aprobados. Ver docs/decisiones/0014-pedidos-y-facturacion.md.

-- AlterTable
ALTER TABLE "lotiva"."empresas" ADD COLUMN     "vencimiento_obligatorio" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "lotiva"."movimientos" ADD COLUMN     "despacho_id" UUID;

-- CreateTable
CREATE TABLE "lotiva"."despachos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "pedido_id" UUID NOT NULL,
    "almacen_id" UUID NOT NULL,
    "nota" TEXT,
    "id_solicitud" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "despachos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."despacho_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "despacho_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "lote_id" UUID NOT NULL,
    "lote_codigo" TEXT NOT NULL,
    "vencimiento" DATE,
    "cantidad" DECIMAL(18,6) NOT NULL,

    CONSTRAINT "despacho_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "despachos_empresa_id_pedido_id_idx" ON "lotiva"."despachos"("empresa_id", "pedido_id");

-- CreateIndex
CREATE UNIQUE INDEX "despachos_empresa_id_correlativo_key" ON "lotiva"."despachos"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "despachos_empresa_id_id_solicitud_key" ON "lotiva"."despachos"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "despachos_empresa_id_id_key" ON "lotiva"."despachos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "despacho_lineas_empresa_id_producto_id_idx" ON "lotiva"."despacho_lineas"("empresa_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "despacho_lineas_despacho_id_orden_key" ON "lotiva"."despacho_lineas"("despacho_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."movimientos" ADD CONSTRAINT "movimientos_empresa_id_despacho_id_fkey" FOREIGN KEY ("empresa_id", "despacho_id") REFERENCES "lotiva"."despachos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_empresa_id_pedido_id_fkey" FOREIGN KEY ("empresa_id", "pedido_id") REFERENCES "lotiva"."pedidos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despacho_lineas" ADD CONSTRAINT "despacho_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despacho_lineas" ADD CONSTRAINT "despacho_lineas_empresa_id_despacho_id_fkey" FOREIGN KEY ("empresa_id", "despacho_id") REFERENCES "lotiva"."despachos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despacho_lineas" ADD CONSTRAINT "despacho_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despacho_lineas" ADD CONSTRAINT "despacho_lineas_empresa_id_lote_id_fkey" FOREIGN KEY ("empresa_id", "lote_id") REFERENCES "lotiva"."lotes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Reglas que la base también hace cumplir ----------------------------------------

-- La empresa puede exigir vencimiento en todo ingreso de stock.
GRANT UPDATE (vencimiento_obligatorio) ON "lotiva"."empresas" TO lotiva_api;

-- Un pedido queda "despachado" cuando salió todo lo que pedía.
ALTER TABLE "lotiva"."pedidos"
  DROP CONSTRAINT "pedidos_estado",
  ADD CONSTRAINT "pedidos_estado" CHECK ("estado" IN ('por_aprobar', 'aprobado', 'despachado', 'anulado')),
  DROP CONSTRAINT "pedidos_aprobacion",
  ADD CONSTRAINT "pedidos_aprobacion"
    CHECK (("aprobado_por_id" IS NULL) = ("aprobado_en" IS NULL)
           AND ("estado" NOT IN ('aprobado', 'despachado') OR "aprobado_por_id" IS NOT NULL));

-- Tipo de movimiento nuevo: la salida por despacho, ligada a su documento.
ALTER TABLE "lotiva"."movimientos"
  DROP CONSTRAINT "movimientos_tipo",
  ADD CONSTRAINT "movimientos_tipo" CHECK ("tipo" IN (
    'ingreso_compra', 'anulacion_compra',
    'inventario_inicial', 'ajuste_entrada', 'ajuste_salida', 'merma',
    'transferencia_salida', 'transferencia_entrada', 'fraccionamiento_merma',
    'despacho_salida')),
  ADD CONSTRAINT "movimientos_despacho"
    CHECK (("tipo" = 'despacho_salida') = ("despacho_id" IS NOT NULL)),
  DROP CONSTRAINT "movimientos_sentido",
  ADD CONSTRAINT "movimientos_sentido" CHECK (
    ("tipo" IN ('ingreso_compra', 'inventario_inicial', 'ajuste_entrada', 'transferencia_entrada')
      AND "cantidad" > 0)
    OR ("tipo" IN ('anulacion_compra', 'ajuste_salida', 'merma', 'transferencia_salida',
                   'fraccionamiento_merma', 'despacho_salida')
      AND "cantidad" < 0));

ALTER TABLE "lotiva"."despachos"
  ADD CONSTRAINT "despachos_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "despachos_nota" CHECK (char_length("nota") BETWEEN 1 AND 300);

ALTER TABLE "lotiva"."despacho_lineas"
  ADD CONSTRAINT "despacho_lineas_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "despacho_lineas_cantidad" CHECK ("cantidad" > 0);

-- Acceso de la API, siempre dentro de su empresa ----------------------------------

ALTER TABLE "lotiva"."despachos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."despacho_lineas" ENABLE ROW LEVEL SECURITY;

-- No se editan ni se borran.
GRANT SELECT, INSERT ON "lotiva"."despachos" TO lotiva_api;
GRANT SELECT, INSERT ON "lotiva"."despacho_lineas" TO lotiva_api;

CREATE POLICY despachos_empresa ON "lotiva"."despachos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
CREATE POLICY despacho_lineas_empresa ON "lotiva"."despacho_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permiso nuevo en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'pedidos.despachar'),
    ('almacen', 'pedidos.despachar')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
