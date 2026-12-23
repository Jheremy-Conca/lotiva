-- CreateTable
CREATE TABLE "lotiva"."numeraciones" (
    "empresa_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "siguiente" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "numeraciones_pkey" PRIMARY KEY ("empresa_id","tipo")
);

-- CreateTable
CREATE TABLE "lotiva"."categorias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."productos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "categoria_id" UUID,
    "unidad_base" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."presentaciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "producto_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "cantidad" DECIMAL(18,6) NOT NULL,
    "unidad" TEXT NOT NULL,

    CONSTRAINT "presentaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categorias_empresa_id_id_key" ON "lotiva"."categorias"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "productos_empresa_id_nombre_idx" ON "lotiva"."productos"("empresa_id", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "productos_empresa_id_codigo_key" ON "lotiva"."productos"("empresa_id", "codigo");

-- CreateIndex
CREATE UNIQUE INDEX "productos_empresa_id_id_key" ON "lotiva"."productos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "presentaciones_empresa_id_producto_id_idx" ON "lotiva"."presentaciones"("empresa_id", "producto_id");

-- AddForeignKey
ALTER TABLE "lotiva"."numeraciones" ADD CONSTRAINT "numeraciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."categorias" ADD CONSTRAINT "categorias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."productos" ADD CONSTRAINT "productos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."productos" ADD CONSTRAINT "productos_empresa_id_categoria_id_fkey" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "lotiva"."categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."presentaciones" ADD CONSTRAINT "presentaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."presentaciones" ADD CONSTRAINT "presentaciones_empresa_id_producto_id_fkey" FOREIGN KEY ("empresa_id", "producto_id") REFERENCES "lotiva"."productos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que la base también cuida -------------------------------------------

-- El nombre de una categoría no se repite en la empresa (sin importar mayúsculas).
CREATE UNIQUE INDEX "categorias_empresa_id_nombre_key"
  ON "lotiva"."categorias" ("empresa_id", lower("nombre"));
ALTER TABLE "lotiva"."categorias"
  ADD CONSTRAINT "categorias_nombre_check" CHECK (length(btrim(nombre)) > 0);

ALTER TABLE "lotiva"."productos"
  ADD CONSTRAINT "productos_unidad_base_check" CHECK (unidad_base IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "productos_codigo_check" CHECK (codigo ~ '^P-[0-9]{5,}$'),
  ADD CONSTRAINT "productos_nombre_check" CHECK (length(btrim(nombre)) > 0);

-- El nombre de una presentación no se repite en el mismo producto.
CREATE UNIQUE INDEX "presentaciones_producto_id_nombre_key"
  ON "lotiva"."presentaciones" ("producto_id", lower("nombre"));
ALTER TABLE "lotiva"."presentaciones"
  ADD CONSTRAINT "presentaciones_unidad_check" CHECK (unidad IN ('g', 'kg', 'ml', 'L', 'unidad')),
  ADD CONSTRAINT "presentaciones_cantidad_check" CHECK (cantidad > 0),
  ADD CONSTRAINT "presentaciones_nombre_check" CHECK (length(btrim(nombre)) > 0);

ALTER TABLE "lotiva"."numeraciones"
  ADD CONSTRAINT "numeraciones_siguiente_check" CHECK (siguiente > 0);

-- Seguridad entre empresas (RLS) -----------------------------------------------

ALTER TABLE "lotiva"."numeraciones"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."categorias"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."productos"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."presentaciones" ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON "lotiva"."numeraciones" TO lotiva_api;
GRANT UPDATE (siguiente) ON "lotiva"."numeraciones" TO lotiva_api;
CREATE POLICY numeraciones_empresa ON "lotiva"."numeraciones" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Categorías y productos no se borran: se desactivan. El código del producto no cambia.
GRANT SELECT, INSERT ON "lotiva"."categorias" TO lotiva_api;
GRANT UPDATE (nombre, activa, actualizado_en) ON "lotiva"."categorias" TO lotiva_api;
CREATE POLICY categorias_empresa ON "lotiva"."categorias" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

GRANT SELECT, INSERT ON "lotiva"."productos" TO lotiva_api;
GRANT UPDATE (nombre, categoria_id, unidad_base, activo, actualizado_en)
  ON "lotiva"."productos" TO lotiva_api;
CREATE POLICY productos_empresa ON "lotiva"."productos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Por ahora las presentaciones se reemplazan al editar el producto. Cuando las
-- cotizaciones las usen (paso 3), dejarán de borrarse.
GRANT SELECT, INSERT, DELETE ON "lotiva"."presentaciones" TO lotiva_api;
CREATE POLICY presentaciones_empresa ON "lotiva"."presentaciones" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen (ROLES_BASE en packages/shared).
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'productos.ver'),
    ('encargado', 'productos.editar'),
    ('vendedor', 'productos.ver'),
    ('solo_lectura', 'productos.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
