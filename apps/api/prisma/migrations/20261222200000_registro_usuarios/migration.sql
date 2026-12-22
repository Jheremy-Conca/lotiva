-- Alta de usuarios por invitación.
--
-- 1) La API puede crear el registro de una persona invitada, solo dentro de una
--    empresa activa. La persona se agrega a la empresa en la misma transacción.
-- 2) Para invitar a alguien que ya tiene cuenta en otra empresa, la API necesita
--    saber su id a partir del correo. RLS no le deja ver ese usuario, así que
--    se usa una función acotada: recibe un correo y devuelve solo el id.

GRANT INSERT ON "lotiva"."usuarios" TO lotiva_api;
CREATE POLICY usuarios_crear ON "lotiva"."usuarios" FOR INSERT TO lotiva_api
  WITH CHECK ("lotiva".empresa_actual() IS NOT NULL);

CREATE FUNCTION "lotiva"."usuario_por_correo"(correo_buscado text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  AS $$
    SELECT u.id
      FROM "lotiva"."usuarios" u
     WHERE u.correo = lower(trim(correo_buscado))
       AND "lotiva".empresa_actual() IS NOT NULL
  $$;

REVOKE ALL ON FUNCTION "lotiva"."usuario_por_correo"(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "lotiva"."usuario_por_correo"(text) TO lotiva_api;
