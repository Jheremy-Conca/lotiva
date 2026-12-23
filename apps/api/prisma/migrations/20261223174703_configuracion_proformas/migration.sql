-- CreateTable
CREATE TABLE "lotiva"."configuraciones_proformas" (
    "empresa_id" UUID NOT NULL,
    "serie" TEXT NOT NULL,
    "tasa_igv" DECIMAL(5,2) NOT NULL,
    "dias_vigencia" INTEGER NOT NULL,
    "condiciones_pago" TEXT[],
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuraciones_proformas_pkey" PRIMARY KEY ("empresa_id")
);

-- AddForeignKey
ALTER TABLE "lotiva"."configuraciones_proformas" ADD CONSTRAINT "configuraciones_proformas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que la base también cuida -------------------------------------------

ALTER TABLE "lotiva"."configuraciones_proformas"
  ADD CONSTRAINT "configuraciones_proformas_serie_check" CHECK (serie ~ '^[A-Z0-9]{4}$'),
  ADD CONSTRAINT "configuraciones_proformas_tasa_igv_check" CHECK (tasa_igv >= 0 AND tasa_igv <= 100),
  ADD CONSTRAINT "configuraciones_proformas_dias_vigencia_check"
    CHECK (dias_vigencia >= 0 AND dias_vigencia <= 365),
  ADD CONSTRAINT "configuraciones_proformas_condiciones_check"
    CHECK (cardinality(condiciones_pago) <= 20);

-- Seguridad entre empresas (RLS) -----------------------------------------------

ALTER TABLE "lotiva"."configuraciones_proformas" ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON "lotiva"."configuraciones_proformas" TO lotiva_api;
GRANT UPDATE (serie, tasa_igv, dias_vigencia, condiciones_pago, actualizado_en)
  ON "lotiva"."configuraciones_proformas" TO lotiva_api;
CREATE POLICY configuraciones_proformas_empresa ON "lotiva"."configuraciones_proformas"
  FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
