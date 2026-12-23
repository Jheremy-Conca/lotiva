-- Almacenes y proveedores, y el rol Almacén (paso 4, tarea 4a).

-- CreateTable
CREATE TABLE "lotiva"."almacenes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "almacenes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."proveedores" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "tipo_documento" TEXT NOT NULL,
    "numero_documento" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT,
    "contacto" TEXT,
    "telefono" TEXT,
    "correo" TEXT,
    "notas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proveedores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "almacenes_empresa_id_id_key" ON "lotiva"."almacenes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "proveedores_empresa_id_nombre_idx" ON "lotiva"."proveedores"("empresa_id", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "proveedores_empresa_id_tipo_documento_numero_documento_key" ON "lotiva"."proveedores"("empresa_id", "tipo_documento", "numero_documento");

-- CreateIndex
CREATE UNIQUE INDEX "proveedores_empresa_id_id_key" ON "lotiva"."proveedores"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "lotiva"."almacenes" ADD CONSTRAINT "almacenes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proveedores" ADD CONSTRAINT "proveedores_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que la base también cuida -------------------------------------------

-- El nombre del almacén no se repite en la empresa, sin importar mayúsculas.
CREATE UNIQUE INDEX "almacenes_empresa_id_nombre_key"
  ON "lotiva"."almacenes" ("empresa_id", lower("nombre"));

ALTER TABLE "lotiva"."almacenes"
  ADD CONSTRAINT "almacenes_nombre_check" CHECK (length(btrim(nombre)) BETWEEN 1 AND 80);

ALTER TABLE "lotiva"."proveedores"
  ADD CONSTRAINT "proveedores_documento_check" CHECK (
    (tipo_documento = 'ruc' AND numero_documento ~ '^[0-9]{11}$')
    OR (tipo_documento = 'extranjero' AND numero_documento ~ '^[A-Z0-9][A-Z0-9 ./-]{2,19}$')
  ),
  ADD CONSTRAINT "proveedores_nombre_check" CHECK (length(btrim(nombre)) > 0);

-- Seguridad entre empresas (RLS) -----------------------------------------------

ALTER TABLE "lotiva"."almacenes"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."proveedores" ENABLE ROW LEVEL SECURITY;

-- No se borran: se desactivan. La empresa y la fecha de alta no cambian.
GRANT SELECT, INSERT ON "lotiva"."almacenes" TO lotiva_api;
GRANT UPDATE (nombre, direccion, activo, actualizado_en) ON "lotiva"."almacenes" TO lotiva_api;
CREATE POLICY almacenes_empresa ON "lotiva"."almacenes" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

GRANT SELECT, INSERT ON "lotiva"."proveedores" TO lotiva_api;
GRANT UPDATE (tipo_documento, numero_documento, nombre, direccion, contacto, telefono, correo,
              notas, activo, actualizado_en)
  ON "lotiva"."proveedores" TO lotiva_api;
CREATE POLICY proveedores_empresa ON "lotiva"."proveedores" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Datos para las empresas que ya existen ---------------------------------------

-- Cada empresa empieza con un almacén, que después puede renombrar.
INSERT INTO "lotiva"."almacenes" (empresa_id, nombre)
SELECT id, 'Almacén principal' FROM "lotiva"."empresas";

-- Rol nuevo "Almacén" (ver ROLES_BASE en packages/shared).
INSERT INTO "lotiva"."roles" (empresa_id, codigo, nombre, actualizado_en)
SELECT id, 'almacen', 'Almacén', CURRENT_TIMESTAMP FROM "lotiva"."empresas"
ON CONFLICT DO NOTHING;

-- Permisos nuevos en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'proveedores.ver'),
    ('encargado', 'proveedores.editar'),
    ('almacen', 'empresa.ver'),
    ('almacen', 'productos.ver'),
    ('almacen', 'proveedores.ver'),
    ('solo_lectura', 'proveedores.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
