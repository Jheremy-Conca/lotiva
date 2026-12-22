-- Datos de la empresa.
--
-- La API solo puede cambiar los datos editables de su empresa: razón social,
-- nombre comercial, dirección y logo. El RUC, el estado y la fecha de alta
-- quedan fuera de su alcance aunque el código lo intentara.

REVOKE UPDATE ON "lotiva"."empresas" FROM lotiva_api;
GRANT UPDATE (razon_social, nombre_comercial, direccion, logo_ruta, actualizado_en)
  ON "lotiva"."empresas" TO lotiva_api;
