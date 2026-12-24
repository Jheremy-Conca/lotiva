-- AlterTable
ALTER TABLE "lotiva"."pedido_lineas" ADD COLUMN     "descuento" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "descuento_monto" DECIMAL(16,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "lotiva"."proforma_lineas" ADD COLUMN     "descuento" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "descuento_en" TIMESTAMPTZ(3),
ADD COLUMN     "descuento_monto" DECIMAL(16,2) NOT NULL DEFAULT 0,
ADD COLUMN     "descuento_por_id" UUID,
ADD COLUMN     "motivo_descuento" TEXT;

-- AlterTable
ALTER TABLE "lotiva"."proformas" ADD COLUMN     "descuento_aprobado_en" TIMESTAMPTZ(3),
ADD COLUMN     "descuento_aprobado_por_id" UUID,
ADD COLUMN     "descuento_maximo" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "descuentos" DECIMAL(16,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "lotiva"."configuraciones_ventas" (
    "empresa_id" UUID NOT NULL,
    "tope_descuento" DECIMAL(5,2) NOT NULL,
    "dias_aviso_solicitud" INTEGER NOT NULL,
    "dias_aviso_proforma" INTEGER NOT NULL,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "configuraciones_ventas_pkey" PRIMARY KEY ("empresa_id")
);

-- CreateTable
CREATE TABLE "lotiva"."avisos_atendidos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "entidad_id" UUID NOT NULL,
    "atendido_por_id" UUID NOT NULL,
    "atendido_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "avisos_atendidos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "avisos_atendidos_empresa_id_tipo_entidad_id_key" ON "lotiva"."avisos_atendidos"("empresa_id", "tipo", "entidad_id");

-- AddForeignKey
ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_descuento_aprobado_por_id_fkey" FOREIGN KEY ("descuento_aprobado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."proforma_lineas" ADD CONSTRAINT "proforma_lineas_descuento_por_id_fkey" FOREIGN KEY ("descuento_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."configuraciones_ventas" ADD CONSTRAINT "configuraciones_ventas_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."avisos_atendidos" ADD CONSTRAINT "avisos_atendidos_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."avisos_atendidos" ADD CONSTRAINT "avisos_atendidos_atendido_por_id_fkey" FOREIGN KEY ("atendido_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- CreateIndex
CREATE INDEX "proformas_empresa_id_estado_vendedor_id_idx" ON "lotiva"."proformas"("empresa_id", "estado", "vendedor_id");


-- Reglas que la base también hace cumplir (decisión 0016) ---------------------------

ALTER TABLE "lotiva"."proforma_lineas"
  ADD CONSTRAINT "proforma_lineas_descuento" CHECK ("descuento" BETWEEN 0 AND 100),
  -- El valor de venta es cantidad × precio menos el descuento, con 2 decimales.
  ADD CONSTRAINT "proforma_lineas_descuento_monto"
    CHECK ("descuento_monto" >= 0
           AND ("descuento" > 0 OR "descuento_monto" = 0)
           AND "importe" + "descuento_monto" = round("cantidad" * "precio", 2)),
  -- Todo descuento guarda por qué, quién y cuándo; sin descuento, nada de eso.
  ADD CONSTRAINT "proforma_lineas_descuento_datos"
    CHECK (("descuento" > 0) = ("motivo_descuento" IS NOT NULL)
           AND ("descuento" > 0) = ("descuento_por_id" IS NOT NULL)
           AND ("descuento" > 0) = ("descuento_en" IS NOT NULL)),
  ADD CONSTRAINT "proforma_lineas_motivo_descuento"
    CHECK (char_length("motivo_descuento") BETWEEN 3 AND 200);

ALTER TABLE "lotiva"."proformas"
  ADD CONSTRAINT "proformas_descuentos" CHECK ("descuentos" >= 0),
  ADD CONSTRAINT "proformas_descuento_maximo" CHECK ("descuento_maximo" BETWEEN 0 AND 100),
  ADD CONSTRAINT "proformas_descuento_aprobado"
    CHECK (("descuento_aprobado_por_id" IS NULL) = ("descuento_aprobado_en" IS NULL)
           AND ("descuento_aprobado_por_id" IS NULL OR "descuento_maximo" > 0)),
  -- Nadie aprueba el descuento de su propia proforma.
  ADD CONSTRAINT "proformas_descuento_aprobador_distinto"
    CHECK ("descuento_aprobado_por_id" <> "vendedor_id");

ALTER TABLE "lotiva"."pedido_lineas"
  ADD CONSTRAINT "pedido_lineas_descuento" CHECK ("descuento" BETWEEN 0 AND 100),
  ADD CONSTRAINT "pedido_lineas_descuento_monto"
    CHECK ("descuento_monto" >= 0 AND ("descuento" > 0 OR "descuento_monto" = 0));

ALTER TABLE "lotiva"."configuraciones_ventas"
  ADD CONSTRAINT "configuraciones_ventas_tope" CHECK ("tope_descuento" BETWEEN 0 AND 100),
  ADD CONSTRAINT "configuraciones_ventas_dias"
    CHECK ("dias_aviso_solicitud" BETWEEN 1 AND 90 AND "dias_aviso_proforma" BETWEEN 1 AND 90);

ALTER TABLE "lotiva"."avisos_atendidos"
  ADD CONSTRAINT "avisos_atendidos_tipo"
    CHECK ("tipo" IN ('cliente_sin_atender', 'proforma_sin_respuesta'));

-- Un borrador con un descuento sobre el tope no sale de borrador sin aprobación, aunque
-- alguien se salte la API. Sin configuración guardada, el tope es 5 % (el mismo valor
-- inicial de OPCIONES_VENTAS_INICIALES en packages/shared).
CREATE FUNCTION "lotiva".exigir_aprobacion_descuento() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  tope NUMERIC;
BEGIN
  IF OLD.estado = 'borrador' AND NEW.estado NOT IN ('borrador', 'anulada')
     AND NEW.descuento_aprobado_por_id IS NULL THEN
    SELECT tope_descuento INTO tope
      FROM "lotiva"."configuraciones_ventas" WHERE empresa_id = NEW.empresa_id;
    IF NEW.descuento_maximo > COALESCE(tope, 5) THEN
      RAISE EXCEPTION 'descuento sobre el tope sin aprobación' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER proformas_aprobacion_descuento
  BEFORE UPDATE OF estado ON "lotiva"."proformas"
  FOR EACH ROW EXECUTE FUNCTION "lotiva".exigir_aprobacion_descuento();

-- Seguridad: solo los datos de la empresa de la sesión ------------------------------

GRANT UPDATE (descuentos, descuento_maximo, descuento_aprobado_por_id, descuento_aprobado_en)
  ON "lotiva"."proformas" TO lotiva_api;

ALTER TABLE "lotiva"."configuraciones_ventas" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "lotiva"."configuraciones_ventas" TO lotiva_api;
GRANT UPDATE (tope_descuento, dias_aviso_solicitud, dias_aviso_proforma, actualizado_en)
  ON "lotiva"."configuraciones_ventas" TO lotiva_api;
CREATE POLICY configuraciones_ventas_empresa ON "lotiva"."configuraciones_ventas" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Un aviso atendido no se borra ni se cambia.
ALTER TABLE "lotiva"."avisos_atendidos" ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON "lotiva"."avisos_atendidos" TO lotiva_api;
CREATE POLICY avisos_atendidos_empresa ON "lotiva"."avisos_atendidos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permiso nuevo en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, 'proformas.aprobar_descuentos'
  FROM "lotiva"."roles" r
 WHERE r.codigo = 'encargado'
ON CONFLICT DO NOTHING;
