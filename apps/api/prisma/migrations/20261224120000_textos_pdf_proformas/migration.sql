-- Textos del PDF de proformas (paso 3, tarea 3f): debajo del nombre de la empresa y al pie.
ALTER TABLE "lotiva"."configuraciones_proformas"
  ADD COLUMN "texto_encabezado" TEXT,
  ADD COLUMN "texto_pie" TEXT;

ALTER TABLE "lotiva"."configuraciones_proformas"
  ADD CONSTRAINT "configuraciones_proformas_textos" CHECK (
    char_length("texto_encabezado") <= 200 AND char_length("texto_pie") <= 1000);

GRANT UPDATE (texto_encabezado, texto_pie) ON "lotiva"."configuraciones_proformas" TO lotiva_api;
