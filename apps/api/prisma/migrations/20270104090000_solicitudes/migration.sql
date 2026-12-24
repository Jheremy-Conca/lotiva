-- CreateTable
CREATE TABLE "lotiva"."solicitudes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "empresa_id" UUID NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'por_cotizar',
    "cliente_id" UUID NOT NULL,
    "vendedor_id" UUID NOT NULL,
    "mensaje" TEXT NOT NULL,
    "proxima_accion" TEXT,
    "proxima_fecha" DATE,
    "proforma_id" UUID,
    "cerrada_por_id" UUID,
    "cerrada_en" TIMESTAMPTZ(3),
    "motivo_cierre" TEXT,
    "id_solicitud" UUID NOT NULL,
    "creada_por_id" UUID NOT NULL,
    "creada_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "solicitudes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "solicitudes_empresa_id_vendedor_id_estado_proxima_fecha_idx" ON "lotiva"."solicitudes"("empresa_id", "vendedor_id", "estado", "proxima_fecha");

-- CreateIndex
CREATE INDEX "solicitudes_empresa_id_estado_proxima_fecha_idx" ON "lotiva"."solicitudes"("empresa_id", "estado", "proxima_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "solicitudes_empresa_id_id_solicitud_key" ON "lotiva"."solicitudes"("empresa_id", "id_solicitud");

-- CreateIndex
CREATE UNIQUE INDEX "solicitudes_empresa_id_id_key" ON "lotiva"."solicitudes"("empresa_id", "id");

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "lotiva"."empresas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_empresa_id_cliente_id_fkey" FOREIGN KEY ("empresa_id", "cliente_id") REFERENCES "lotiva"."clientes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_empresa_id_vendedor_id_fkey" FOREIGN KEY ("empresa_id", "vendedor_id") REFERENCES "lotiva"."membresias"("empresa_id", "usuario_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_empresa_id_proforma_id_fkey" FOREIGN KEY ("empresa_id", "proforma_id") REFERENCES "lotiva"."proformas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_cerrada_por_id_fkey" FOREIGN KEY ("cerrada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotiva"."solicitudes" ADD CONSTRAINT "solicitudes_creada_por_id_fkey" FOREIGN KEY ("creada_por_id") REFERENCES "lotiva"."usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Reglas que la base también hace cumplir ----------------------------------------

ALTER TABLE "lotiva"."solicitudes"
  ADD CONSTRAINT "solicitudes_estado" CHECK ("estado" IN ('por_cotizar', 'enviada', 'ganada', 'perdida')),
  ADD CONSTRAINT "solicitudes_mensaje" CHECK (char_length("mensaje") BETWEEN 2 AND 1000),
  -- Ninguna solicitud abierta queda sin próxima acción y fecha; una cerrada no las tiene.
  ADD CONSTRAINT "solicitudes_proxima"
    CHECK (("estado" IN ('por_cotizar', 'enviada'))
           = ("proxima_fecha" IS NOT NULL AND "proxima_accion" IS NOT NULL)
           AND ("proxima_fecha" IS NULL) = ("proxima_accion" IS NULL)),
  ADD CONSTRAINT "solicitudes_proxima_accion" CHECK (char_length("proxima_accion") BETWEEN 2 AND 120),
  -- Enviada: con su proforma.
  ADD CONSTRAINT "solicitudes_proforma" CHECK ("estado" <> 'enviada' OR "proforma_id" IS NOT NULL),
  -- Cerrada (ganada o perdida): quién y cuándo; perdida, además, el motivo.
  ADD CONSTRAINT "solicitudes_cierre"
    CHECK (("estado" IN ('ganada', 'perdida')) = ("cerrada_por_id" IS NOT NULL)
           AND ("cerrada_por_id" IS NULL) = ("cerrada_en" IS NULL)
           AND ("estado" <> 'perdida' OR "motivo_cierre" IS NOT NULL)
           AND ("motivo_cierre" IS NULL OR "estado" IN ('ganada', 'perdida'))),
  ADD CONSTRAINT "solicitudes_motivo" CHECK (char_length("motivo_cierre") BETWEEN 1 AND 300);

-- Seguridad: solo los datos de la empresa de la sesión ------------------------------

ALTER TABLE "lotiva"."solicitudes" ENABLE ROW LEVEL SECURITY;

-- No se borran. Cambian el estado, el seguimiento, la proforma y el cierre; el cliente, el
-- mensaje y quién la registró se quedan como se escribieron.
GRANT SELECT, INSERT ON "lotiva"."solicitudes" TO lotiva_api;
GRANT UPDATE (estado, vendedor_id, proxima_accion, proxima_fecha, proforma_id, cerrada_por_id,
  cerrada_en, motivo_cierre, actualizado_en)
  ON "lotiva"."solicitudes" TO lotiva_api;

CREATE POLICY solicitudes_empresa ON "lotiva"."solicitudes" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Permisos nuevos en los roles que ya existen. El Administrador siempre tiene todos.
INSERT INTO "lotiva"."rol_permisos" (empresa_id, rol_id, permiso)
SELECT r.empresa_id, r.id, p.permiso
  FROM "lotiva"."roles" r
  JOIN (VALUES
    ('encargado', 'solicitudes.usar'),
    ('encargado', 'solicitudes.ver_todas'),
    ('vendedor', 'solicitudes.usar')
  ) AS p(codigo, permiso) ON p.codigo = r.codigo
ON CONFLICT DO NOTHING;
