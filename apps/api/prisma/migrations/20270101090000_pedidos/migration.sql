-- CreateTable
CREATE TABLE "lotiva"."pedidos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'por_aprobar',
    "proforma_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "cliente_tipo_documento" TEXT NOT NULL,
    "cliente_numero_documento" TEXT NOT NULL,
    "cliente_nombre" TEXT NOT NULL,
    "cliente_direccion" TEXT,
    "vendedor_id" UUID NOT NULL,
    "almacen_id" UUID NOT NULL,
    "moneda" TEXT NOT NULL,
    "tipo_cambio" DECIMAL(7,3),
    "tasa_igv" DECIMAL(5,2) NOT NULL,
    "gravado" DECIMAL(16,2) NOT NULL,
    "igv" DECIMAL(16,2) NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "nota" TEXT,
    "id_solicitud" UUID NOT NULL,
    "creado_por_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aprobado_por_id" UUID,
    "aprobado_en" TIMESTAMPTZ(3),
    "anulado_por_id" UUID,
    "anulado_en" TIMESTAMPTZ(3),
    "motivo_anulacion" TEXT,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."pedido_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "pedido_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "precio" DECIMAL(16,4) NOT NULL,
    "importe" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "pedido_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pedidos_empresa_id_creado_en_idx" ON "lotiva"."pedidos"("empresa_id", "creado_en" DESC);

-- CreateIndex
CREATE INDEX "pedidos_empresa_id_almacen_id_estado_idx" ON "lotiva"."pedidos"("empresa_id", "almacen_id", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_empresa_id_correlativo_key" ON "lotiva"."pedidos"("empresa_id", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_empresa_id_id_solicitud_key" ON "lotiva"."pedidos"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_empresa_id_id_key" ON "lotiva"."pedidos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "pedido_lineas_empresa_id_producto_id_idx" ON "lotiva"."pedido_lineas"("empresa_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "pedido_lineas_pedido_id_orden_key" ON "lotiva"."pedido_lineas"("pedido_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_empresa_id_proforma_id_fkey" FOREIGN KEY ("empresa_id", "proforma_id") REFERENCES "lotiva"."proformas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_empresa_id_cliente_id_fkey" FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "lotiva"."clientes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_empresa_id_vendedor_id_fkey" FOREIGN KEY ("empresa_id", "vendedor_id") REFERENCES "lotiva"."membresias"("empresa_id", "usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_empresa_id_almacen_id_fkey" FOREIGN KEY ("empresa_id", "almacen_id") REFERENCES "lotiva"."almacenes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_creado_por_id_fkey" FOREIGN KEY ("creado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_aprobado_por_id_fkey" FOREIGN KEY ("aprobado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedidos" ADD CONSTRAINT "pedidos_anulado_por_id_fkey" FOREIGN KEY ("anulado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedido_lineas" ADD CONSTRAINT "pedido_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedido_lineas" ADD CONSTRAINT "pedido_lineas_empresa_id_pedido_id_fkey" FOREIGN KEY ("empresa_id", "pedido_id") REFERENCES "lotiva"."pedidos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."pedido_lineas" ADD CONSTRAINT "pedido_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que la base también hace cumplir ----------------------------------------

ALTER TABLE "lotiva"."pedidos"
  ADD CONSTRAINT "pedidos_estado" CHECK ("estado" IN ('por_aprobar', 'aprobado', 'anulado')),
  ADD CONSTRAINT "pedidos_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "pedidos_moneda" CHECK ("moneda" IN ('PEN', 'USD')),
  ADD CONSTRAINT "pedidos_tipo_cambio" CHECK (("moneda" = 'USD') = ("tipo_cambio" IS NOT NULL)),
  ADD CONSTRAINT "pedidos_montos" CHECK ("gravado" >= 0 AND "igv" >= 0 AND "total" = "gravado" + "igv"),
  ADD CONSTRAINT "pedidos_nota" CHECK (char_length("nota") <= 300),
  -- Aprobado guarda quién y cuándo; anulado, además, el motivo.
  ADD CONSTRAINT "pedidos_aprobacion"
    CHECK (("aprobado_por_id" IS NULL) = ("aprobado_en" IS NULL)
           AND ("estado" <> 'aprobado' OR "aprobado_por_id" IS NOT NULL)),
  ADD CONSTRAINT "pedidos_anulacion"
    CHECK (("estado" = 'anulado') = ("anulado_por_id" IS NOT NULL)
           AND ("anulado_por_id" IS NULL) = ("anulado_en" IS NULL)
           AND ("anulado_por_id" IS NULL) = ("motivo_anulacion" IS NULL)),
  ADD CONSTRAINT "pedidos_motivo" CHECK (char_length("motivo_anulacion") BETWEEN 3 AND 300);

-- Una proforma tiene a lo más un pedido vigente.
CREATE UNIQUE INDEX "pedidos_proforma_vigente" ON "lotiva"."pedidos" ("empresa_id", "proforma_id")
  WHERE "estado" <> 'anulado';

ALTER TABLE "lotiva"."pedido_lineas"
  ADD CONSTRAINT "pedido_lineas_unidad" CHECK ("unidad" IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "pedido_lineas_cantidad" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "pedido_lineas_precio" CHECK ("precio" >= 0 AND "importe" >= 0);

-- Seguridad: solo los datos de la empresa de la sesión ------------------------------

ALTER TABLE "lotiva"."pedidos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."pedido_lineas" ENABLE ROW LEVEL SECURITY;

-- No se borran: se anulan. Solo cambian el estado y los datos de aprobación y anulación.
GRANT SELECT, INSERT ON "lotiva"."pedidos" TO lotiva_api;
GRANT UPDATE (estado, aprobado_por_id, aprobado_en, anulado_por_id, anulado_en,
  motivo_anulacion, actualizado_en)
  ON "lotiva"."pedidos" TO lotiva_api;
GRANT SELECT, INSERT ON "lotiva"."pedido_lineas" TO lotiva_api;

CREATE POLICY pedidos_empresa ON "lotiva"."pedidos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
CREATE POLICY pedido_lineas_empresa ON "lotiva"."pedido_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'pedidos.ver'),
    ('encargado', 'pedidos.crear'),
    ('encargado', 'pedidos.aprobar'),
    ('almacen', 'pedidos.ver'),
    ('vendedor', 'pedidos.ver'),
    ('vendedor', 'pedidos.crear'),
    ('solo_lectura', 'pedidos.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
