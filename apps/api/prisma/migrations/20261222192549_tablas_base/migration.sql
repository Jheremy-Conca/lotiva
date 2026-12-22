-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "lotiva";

-- CreateTable
CREATE TABLE "lotiva"."empresas" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ruc" CHAR(11) NOT NULL,
    "razon_social" TEXT NOT NULL,
    "nombre_comercial" TEXT,
    "direccion" TEXT,
    "logo_ruta" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "empresas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."usuarios" (
    "id" UUID NOT NULL,
    "correo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "empresa_activa_id" UUID,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."rol_permisos" (
    "empresa_id" UUID NOT NULL,
    "rol_id" UUID NOT NULL,
    "permiso" TEXT NOT NULL,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rol_permisos_pkey" PRIMARY KEY ("rol_id","permiso")
);

-- CreateTable
CREATE TABLE "lotiva"."membresias" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID NOT NULL,
    "rol_id" UUID NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membresias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lotiva"."auditoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "usuario_id" UUID,
    "fecha" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entidad" TEXT NOT NULL,
    "entidad_id" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "valor_anterior" JSONB,
    "valor_nuevo" JSONB,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "empresas_ruc_key" ON "lotiva"."empresas"("ruc");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_correo_key" ON "lotiva"."usuarios"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "roles_empresa_id_codigo_key" ON "lotiva"."roles"("empresa_id", "codigo");

-- CreateIndex
CREATE UNIQUE INDEX "roles_empresa_id_id_key" ON "lotiva"."roles"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "rol_permisos_empresa_id_idx" ON "lotiva"."rol_permisos"("empresa_id");

-- CreateIndex
CREATE INDEX "membresias_usuario_id_idx" ON "lotiva"."membresias"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "membresias_empresa_id_usuario_id_key" ON "lotiva"."membresias"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "auditoria_empresa_id_fecha_idx" ON "lotiva"."auditoria"("empresa_id", "fecha" DESC);

-- AddForeignKey
ALTER TABLE "lotiva"."usuarios" ADD CONSTRAINT "usuarios_empresa_activa_id_fkey" FOREIGN KEY ("empresa_activa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."roles" ADD CONSTRAINT "roles_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."rol_permisos" ADD CONSTRAINT "rol_permisos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."rol_permisos" ADD CONSTRAINT "rol_permisos_empresa_id_rol_id_fkey" FOREIGN KEY ("empresa_id", "rol_id") REFERENCES "lotiva"."roles"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."membresias" ADD CONSTRAINT "membresias_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."membresias" ADD CONSTRAINT "membresias_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."membresias" ADD CONSTRAINT "membresias_empresa_id_rol_id_fkey" FOREIGN KEY ("empresa_id", "rol_id") REFERENCES "lotiva"."roles"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."auditoria" ADD CONSTRAINT "auditoria_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."auditoria" ADD CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
