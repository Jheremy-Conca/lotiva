-- CreateTable
CREATE TABLE "lotiva"."importaciones" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "huella" CHAR(64) NOT NULL,
    "archivo" TEXT NOT NULL,
    "usuario_id" UUID NOT NULL,
    "nuevos" INTEGER NOT NULL,
    "actualizados" INTEGER NOT NULL,
    "sin_cambios" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "importaciones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "importaciones_empresa_id_tipo_huella_key" ON "lotiva"."importaciones"("empresa_id", "tipo", "huella");

-- AddForeignKey
ALTER TABLE "lotiva"."importaciones" ADD CONSTRAINT "importaciones_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."importaciones" ADD CONSTRAINT "importaciones_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que Prisma no expresa ------------------------------------------------

ALTER TABLE "lotiva"."importaciones"
  ADD CONSTRAINT importaciones_tipo_valido CHECK (tipo IN ('clientes', 'productos')),
  ADD CONSTRAINT importaciones_huella_valida CHECK (huella ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT importaciones_conteos_validos
    CHECK (nuevos >= 0 AND actualizados >= 0 AND sin_cambios >= 0);

-- Seguridad entre empresas (RLS) -----------------------------------------------

-- Es un registro: no se modifica ni se borra.
ALTER TABLE "lotiva"."importaciones" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "lotiva"."importaciones" TO lotiva_api;
CREATE POLICY importaciones_empresa ON "lotiva"."importaciones" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual() AND usuario_id = "lotiva".usuario_actual());

-- Permiso nuevo en los roles que ya existen (ROLES_BASE en packages/shared).
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, 'importaciones.usar'
  FROM "lotiva"."roles" r
 WHERE r.codigo = 'encargado'
ON CONFLICT DO NOTHING;
