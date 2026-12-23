-- Aprobar, rechazar y anular proformas (paso 3, tarea 3e).
ALTER TABLE "lotiva"."proformas" ADD COLUMN     "anulada_en" TIMESTAMPTZ(3),
ADD COLUMN     "anulada_por_id" UUID,
ADD COLUMN     "motivo_anulacion" TEXT,
ADD COLUMN     "motivo_rechazo" TEXT,
ADD COLUMN     "revisada_en" TIMESTAMPTZ(3),
ADD COLUMN     "revisada_por_id" UUID;

ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_revisada_por_id_fkey" FOREIGN KEY ("revisada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "lotiva"."proformas" ADD CONSTRAINT "proformas_anulada_por_id_fkey" FOREIGN KEY ("anulada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que la base también hace cumplir.
ALTER TABLE "lotiva"."proformas"
  -- Nadie aprueba ni rechaza su propia proforma.
  ADD CONSTRAINT "proformas_revisor_distinto" CHECK ("revisada_por_id" <> "vendedor_id"),
  -- Quién y cuándo van juntos.
  ADD CONSTRAINT "proformas_revision_completa" CHECK (
    ("revisada_por_id" IS NULL) = ("revisada_en" IS NULL)),
  -- Una aprobada o rechazada dice quién la revisó; una rechazada, por qué.
  ADD CONSTRAINT "proformas_revision" CHECK (
    "estado" NOT IN ('aprobada', 'rechazada') OR "revisada_por_id" IS NOT NULL),
  ADD CONSTRAINT "proformas_rechazo" CHECK (
    ("estado" = 'rechazada') = ("motivo_rechazo" IS NOT NULL)),
  -- Una anulada dice quién, cuándo y por qué; las demás no tienen esos datos.
  ADD CONSTRAINT "proformas_anulacion" CHECK (
    ("estado" = 'anulada') = ("anulada_por_id" IS NOT NULL)
    AND ("anulada_por_id" IS NULL) = ("anulada_en" IS NULL)
    AND ("anulada_por_id" IS NULL) = ("motivo_anulacion" IS NULL)),
  ADD CONSTRAINT "proformas_motivos" CHECK (
    char_length("motivo_rechazo") <= 300 AND char_length("motivo_anulacion") <= 300);

GRANT UPDATE (revisada_por_id, revisada_en, motivo_rechazo, anulada_por_id, anulada_en,
  motivo_anulacion) ON "lotiva"."proformas" TO lotiva_api;

-- Permisos nuevos para los roles que ya existen (los nuevos los reciben al crearse).
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'proformas.aprobar'),
    ('encargado', 'proformas.anular')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
