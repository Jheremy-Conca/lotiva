-- Proformas sin aprobación previa: el vendedor las emite (Borrador → Emitida).
-- Lo que se aprueba es el pedido, cuando el cliente acepta o paga (más adelante).

-- 1. Quitar las reglas del flujo anterior.
ALTER TABLE "lotiva"."proformas"
  DROP CONSTRAINT "proformas_estado",
  DROP CONSTRAINT "proformas_revisor_distinto",
  DROP CONSTRAINT "proformas_revision_completa",
  DROP CONSTRAINT "proformas_revision",
  DROP CONSTRAINT "proformas_rechazo",
  DROP CONSTRAINT "proformas_motivos";

-- 2. Pasar las proformas que ya existen: la aprobada queda emitida (por quien la aprobó);
--    la que estaba por aprobar o rechazada vuelve a borrador.
UPDATE "lotiva"."proformas" SET "estado" = 'emitida' WHERE "estado" = 'aprobada';
UPDATE "lotiva"."proformas"
   SET "estado" = 'borrador', "revisada_por_id" = NULL, "revisada_en" = NULL
 WHERE "estado" IN ('por_aprobar', 'rechazada');
-- Una revisión que no terminó en emisión no se conserva como emisión.
UPDATE "lotiva"."proformas"
   SET "revisada_por_id" = NULL, "revisada_en" = NULL
 WHERE "motivo_rechazo" IS NOT NULL;

-- 3. Quién la emitió y cuándo. El motivo de rechazo ya no existe (queda en la auditoría).
ALTER TABLE "lotiva"."proformas" RENAME COLUMN "revisada_por_id" TO "emitida_por_id";
ALTER TABLE "lotiva"."proformas" RENAME COLUMN "revisada_en" TO "emitida_en";
ALTER TABLE "lotiva"."proformas"
  RENAME CONSTRAINT "proformas_revisada_por_id_fkey" TO "proformas_emitida_por_id_fkey";
ALTER TABLE "lotiva"."proformas" DROP COLUMN "motivo_rechazo";

-- 4. Reglas nuevas, que la base también hace cumplir.
ALTER TABLE "lotiva"."proformas"
  ADD CONSTRAINT "proformas_estado" CHECK ("estado" IN
    ('borrador', 'emitida', 'enviada', 'aceptada', 'vencida', 'anulada')),
  -- Quién y cuándo van juntos; una emitida dice quién la emitió.
  ADD CONSTRAINT "proformas_emision" CHECK (
    ("emitida_por_id" IS NULL) = ("emitida_en" IS NULL)
    AND ("estado" <> 'emitida' OR "emitida_por_id" IS NOT NULL)),
  ADD CONSTRAINT "proformas_motivos" CHECK (char_length("motivo_anulacion") <= 300);

-- 5. El permiso de aprobar proformas ya no existe.
DELETE FROM "lotiva"."rol_permisos" WHERE "permiso" = 'proformas.aprobar';
