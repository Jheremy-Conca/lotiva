-- Proformas y sus líneas (paso 3d). Guardan copia de cliente y productos; no se borran.
-- CreateTable
CREATE TABLE "lotiva"."proformas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "serie" TEXT NOT NULL,
    "correlativo" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'borrador',
    "cliente_id" UUID NOT NULL,
    "cliente_tipo_documento" TEXT NOT NULL,
    "cliente_numero_documento" TEXT NOT NULL,
    "cliente_nombre" TEXT NOT NULL,
    "cliente_direccion" TEXT,
    "vendedor_id" UUID NOT NULL,
    "moneda" TEXT NOT NULL,
    "tipo_cambio" DECIMAL(7,3),
    "fecha_emision" DATE NOT NULL,
    "dias_vigencia" INTEGER NOT NULL,
    "fecha_vencimiento" DATE NOT NULL,
    "condicion_pago" TEXT,
    "tasa_igv" DECIMAL(5,2) NOT NULL,
    "gravado" DECIMAL(16,2) NOT NULL,
    "igv" DECIMAL(16,2) NOT NULL,
    "total" DECIMAL(16,2) NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proformas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."proforma_lineas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "proforma_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "producto_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "precio" DECIMAL(16,4) NOT NULL,
    "importe" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "proforma_lineas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "proformas_empresa_id_fecha_emision_idx" ON "lotiva"."proformas"("empresa_id", "fecha_emision" DESC);

-- CreateIndex
CREATE INDEX "proformas_empresa_id_cliente_id_idx" ON "lotiva"."proformas"("empresa_id", "cliente_id");

-- CreateIndex
CREATE UNIQUE INDEX "proformas_empresa_id_serie_correlativo_key" ON "lotiva"."proformas"("empresa_id", "serie", "correlativo");

-- CreateIndex
CREATE UNIQUE INDEX "proformas_empresa_id_id_key" ON "lotiva"."proformas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "proforma_lineas_empresa_id_producto_id_idx" ON "lotiva"."proforma_lineas"("empresa_id", "producto_id");

-- CreateIndex
CREATE UNIQUE INDEX "proforma_lineas_proforma_id_orden_key" ON "lotiva"."proforma_lineas"("proforma_id", "orden");

-- AddForeignKey
ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_empresa_id_cliente_id_fkey" FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "lotiva"."clientes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_empresa_id_vendedor_id_fkey" FOREIGN KEY ("empresa_id", "vendedor_id") REFERENCES "lotiva"."membresias"("empresa_id", "usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proforma_lineas" ADD CONSTRAINT "proforma_lineas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proforma_lineas" ADD CONSTRAINT "proforma_lineas_empresa_id_proforma_id_fkey" FOREIGN KEY ("empresa_id", "proforma_id") REFERENCES "lotiva"."proformas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proforma_lineas" ADD CONSTRAINT "proforma_lineas_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas en la base, además de las de la API.
ALTER TABLE "lotiva"."proformas"
  ADD CONSTRAINT "proformas_estado" CHECK ("estado" IN
    ('borrador', 'por_aprobar', 'aprobada', 'enviada', 'aceptada', 'rechazada', 'vencida', 'anulada')),
  ADD CONSTRAINT "proformas_moneda" CHECK ("moneda" IN ('PEN', 'USD')),
  ADD CONSTRAINT "proformas_tipo_cambio" CHECK (
    ("moneda" = 'PEN' AND "tipo_cambio" IS NULL) OR ("moneda" = 'USD' AND "tipo_cambio" > 0)),
  ADD CONSTRAINT "proformas_correlativo" CHECK ("correlativo" BETWEEN 1 AND 99999999),
  ADD CONSTRAINT "proformas_vigencia" CHECK (
    "dias_vigencia" BETWEEN 0 AND 365 AND "fecha_vencimiento" = "fecha_emision" + "dias_vigencia"),
  ADD CONSTRAINT "proformas_tasa_igv" CHECK ("tasa_igv" BETWEEN 0 AND 100),
  ADD CONSTRAINT "proformas_totales" CHECK (
    "gravado" >= 0 AND "igv" >= 0 AND "total" = "gravado" + "igv");

ALTER TABLE "lotiva"."proforma_lineas"
  ADD CONSTRAINT "proforma_lineas_cantidad" CHECK ("cantidad" > 0),
  ADD CONSTRAINT "proforma_lineas_precio" CHECK ("precio" > 0),
  ADD CONSTRAINT "proforma_lineas_importe" CHECK ("importe" >= 0);

-- Acceso de la API, siempre dentro de su empresa.
ALTER TABLE "lotiva"."proformas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."proforma_lineas" ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON "lotiva"."proformas" TO lotiva_api;
GRANT UPDATE (estado, cliente_id, cliente_tipo_documento, cliente_numero_documento,
  cliente_nombre, cliente_direccion, moneda, tipo_cambio, dias_vigencia, fecha_vencimiento,
  condicion_pago, tasa_igv, gravado, igv, total, actualizado_en)
  ON "lotiva"."proformas" TO lotiva_api;
CREATE POLICY proformas_empresa ON "lotiva"."proformas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Las líneas de un borrador se reemplazan al editarlo.
GRANT SELECT, INSERT, DELETE ON "lotiva"."proforma_lineas" TO lotiva_api;
CREATE POLICY proforma_lineas_empresa ON "lotiva"."proforma_lineas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos para los roles que ya existen (los nuevos los reciben al crearse).
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'proformas.ver'),
    ('encargado', 'proformas.crear'),
    ('encargado', 'proformas.editar'),
    ('vendedor', 'proformas.ver'),
    ('vendedor', 'proformas.crear'),
    ('solo_lectura', 'proformas.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
