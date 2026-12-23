-- CreateTable
CREATE TABLE "lotiva"."clientes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "tipo_documento" TEXT NOT NULL,
    "numero_documento" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT,
    "vendedor_id" UUID,
    "notas" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."cliente_contactos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "orden" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,
    "telefono" TEXT,
    "correo" TEXT,

    CONSTRAINT "cliente_contactos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "clientes_empresa_id_nombre_idx" ON "lotiva"."clientes"("empresa_id", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_empresa_id_tipo_documento_numero_documento_key" ON "lotiva"."clientes"("empresa_id", "tipo_documento", "numero_documento");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_empresa_id_id_key" ON "lotiva"."clientes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "cliente_contactos_empresa_id_cliente_id_idx" ON "lotiva"."cliente_contactos"("empresa_id", "cliente_id");

-- AddForeignKey
ALTER TABLE "lotiva"."clientes" ADD CONSTRAINT "clientes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."clientes" ADD CONSTRAINT "clientes_empresa_id_vendedor_id_fkey" FOREIGN KEY ("empresa_id", "vendedor_id") REFERENCES "lotiva"."membresias"("empresa_id", "usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."cliente_contactos" ADD CONSTRAINT "cliente_contactos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."cliente_contactos" ADD CONSTRAINT "cliente_contactos_empresa_id_cliente_id_fkey" FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "lotiva"."clientes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que la base también cuida -------------------------------------------

ALTER TABLE "lotiva"."clientes"
  ADD CONSTRAINT "clientes_documento_check" CHECK (
    (tipo_documento = 'ruc' AND numero_documento ~ '^[0-9]{11}$')
    OR (tipo_documento = 'dni' AND numero_documento ~ '^[0-9]{8}$')
  ),
  ADD CONSTRAINT "clientes_nombre_check" CHECK (length(btrim(nombre)) > 0);

ALTER TABLE "lotiva"."cliente_contactos"
  ADD CONSTRAINT "cliente_contactos_nombre_check" CHECK (length(btrim(nombre)) > 0);

-- Seguridad entre empresas (RLS) -----------------------------------------------
-- Igual que en las tablas base: la API solo ve y cambia filas de la empresa actual.

ALTER TABLE "lotiva"."clientes"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."cliente_contactos" ENABLE ROW LEVEL SECURITY;

-- Los clientes no se borran: se desactivan. La empresa y la fecha de alta no cambian.
GRANT SELECT, INSERT ON "lotiva"."clientes" TO lotiva_api;
GRANT UPDATE (tipo_documento, numero_documento, nombre, direccion, vendedor_id, notas, activo,
              actualizado_en)
  ON "lotiva"."clientes" TO lotiva_api;
CREATE POLICY clientes_empresa ON "lotiva"."clientes" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Los contactos se reemplazan al editar el cliente.
GRANT SELECT, INSERT, DELETE ON "lotiva"."cliente_contactos" TO lotiva_api;
CREATE POLICY cliente_contactos_empresa ON "lotiva"."cliente_contactos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen (los de packages/shared, ROLES_BASE).
-- El Administrador no los necesita guardados: siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'clientes.ver'),
    ('encargado', 'clientes.editar'),
    ('vendedor', 'clientes.ver'),
    ('vendedor', 'clientes.editar'),
    ('solo_lectura', 'clientes.ver')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
