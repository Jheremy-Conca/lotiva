-- Paso 5b: el despacho en dos pasos (preparado y despachado). Ver docs/decisiones/0014.

-- AlterTable
ALTER TABLE "lotiva"."despachos" ADD COLUMN     "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "anulado_en" TIMESTAMPTZ(3),
ADD COLUMN     "anulado_por_id" UUID,
ADD COLUMN     "despachado_en" TIMESTAMPTZ(3),
ADD COLUMN     "despachado_por_id" UUID,
ADD COLUMN     "estado" TEXT NOT NULL DEFAULT 'preparado',
ADD COLUMN     "motivo_anulacion" TEXT;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_despachado_por_id_fkey" FOREIGN KEY ("despachado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."despachos" ADD CONSTRAINT "despachos_anulado_por_id_fkey" FOREIGN KEY ("anulado_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Los despachos de antes ya sacaron su stock: quedan como despachados.
UPDATE "lotiva"."despachos" d
   SET "estado" = 'despachado', "despachado_por_id" = d."creado_por_id", "despachado_en" = d."creado_en"
 WHERE EXISTS (SELECT 1 FROM "lotiva"."movimientos" m WHERE m."despacho_id" = d."id");

-- Reglas que la base también hace cumplir ----------------------------------------

ALTER TABLE "lotiva"."despachos"
  ADD CONSTRAINT "despachos_estado" CHECK ("estado" IN ('preparado', 'despachado', 'anulado')),
  -- Despachado guarda quién y cuándo; anulado, quién, cuándo y el motivo.
  ADD CONSTRAINT "despachos_salida"
    CHECK (("estado" = 'despachado') = ("despachado_por_id" IS NOT NULL)
           AND ("despachado_por_id" IS NULL) = ("despachado_en" IS NULL)),
  ADD CONSTRAINT "despachos_anulacion"
    CHECK (("estado" = 'anulado') = ("anulado_por_id" IS NOT NULL)
           AND ("anulado_por_id" IS NULL) = ("anulado_en" IS NULL)
           AND ("anulado_por_id" IS NULL) = ("motivo_anulacion" IS NULL)),
  ADD CONSTRAINT "despachos_motivo" CHECK (char_length("motivo_anulacion") BETWEEN 3 AND 300);

-- Un movimiento de despacho solo puede ser de un despacho despachado: lo asegura la API
-- (cambia el estado en la misma transacción). La API solo cambia las líneas mientras está
-- preparado.
CREATE FUNCTION "lotiva".despacho_lineas_solo_preparado() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  v_estado text;
BEGIN
  -- La regla es para la API; el dueño de las tablas (migraciones, limpieza de pruebas) no.
  IF current_user <> 'lotiva_api' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  SELECT estado INTO v_estado FROM "lotiva"."despachos"
   WHERE id = COALESCE(NEW.despacho_id, OLD.despacho_id);
  IF v_estado IS DISTINCT FROM 'preparado' THEN
    RAISE EXCEPTION 'Las líneas de un despacho solo cambian mientras está preparado';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

CREATE TRIGGER despacho_lineas_solo_preparado
  BEFORE INSERT OR UPDATE OR DELETE ON "lotiva"."despacho_lineas"
  FOR EACH ROW EXECUTE FUNCTION "lotiva".despacho_lineas_solo_preparado();

-- Acceso de la API: corregir (cambia nota y líneas), despachar y anular. No se borra el
-- despacho; sus líneas se reemplazan solo mientras está preparado.
GRANT UPDATE (estado, nota, despachado_por_id, despachado_en, anulado_por_id, anulado_en,
  motivo_anulacion, actualizado_en)
  ON "lotiva"."despachos" TO lotiva_api;
GRANT DELETE ON "lotiva"."despacho_lineas" TO lotiva_api;
