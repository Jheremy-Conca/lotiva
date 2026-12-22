-- Seguridad entre empresas (RLS).
--
-- La API se conecta con el rol "lotiva_api", que:
--   * no es superusuario, no es dueño de las tablas y no puede saltarse RLS;
--   * solo ve las filas de la empresa fijada en la transacción con
--     set_config('app.empresa_id', ..., true) y del usuario en 'app.usuario_id'.
-- Sin esos valores, no ve ninguna fila.
-- La contraseña del rol no va aquí: se fija con `pnpm --filter @lotiva/api db:rol-api`.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lotiva_api') THEN
    CREATE ROLE lotiva_api NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;

-- Nadie más usa el esquema: tampoco los roles de la API web de Supabase.
REVOKE ALL ON SCHEMA "lotiva" FROM PUBLIC;
DO $$
DECLARE
  nombre text;
BEGIN
  FOREACH nombre IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = nombre) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA "lotiva" FROM %I', nombre);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA "lotiva" FROM %I', nombre);
    END IF;
  END LOOP;
END
$$;

GRANT USAGE ON SCHEMA "lotiva" TO lotiva_api;

-- Contexto de la transacción ------------------------------------------------

CREATE FUNCTION "lotiva"."empresa_actual"() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.empresa_id', true), '')::uuid $$;

CREATE FUNCTION "lotiva"."usuario_actual"() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.usuario_id', true), '')::uuid $$;

GRANT EXECUTE ON FUNCTION "lotiva"."empresa_actual"(), "lotiva"."usuario_actual"() TO lotiva_api;

-- RLS en todas las tablas. La API no es dueña de las tablas, así que RLS se le aplica siempre.

ALTER TABLE "lotiva"."empresas"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."usuarios"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."roles"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."rol_permisos" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."membresias"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lotiva"."auditoria"    ENABLE ROW LEVEL SECURITY;


-- Membresías: las de la empresa actual, y las propias (para elegir empresa).
GRANT SELECT, INSERT, UPDATE ON "lotiva"."membresias" TO lotiva_api;
CREATE POLICY membresias_ver ON "lotiva"."membresias" FOR SELECT TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual() OR usuario_id = "lotiva".usuario_actual());
CREATE POLICY membresias_crear ON "lotiva"."membresias" FOR INSERT TO lotiva_api
  WITH CHECK (empresa_id = "lotiva".empresa_actual());
CREATE POLICY membresias_editar ON "lotiva"."membresias" FOR UPDATE TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Empresas: la actual, y aquellas donde el usuario es miembro activo.
GRANT SELECT, UPDATE ON "lotiva"."empresas" TO lotiva_api;
CREATE POLICY empresas_ver ON "lotiva"."empresas" FOR SELECT TO lotiva_api
  USING (
    id = "lotiva".empresa_actual()
    OR EXISTS (
      SELECT 1 FROM "lotiva"."membresias" m
      WHERE m.empresa_id = empresas.id
        AND m.usuario_id = "lotiva".usuario_actual()
        AND m.activa
    )
  );
CREATE POLICY empresas_editar ON "lotiva"."empresas" FOR UPDATE TO lotiva_api
  USING (id = "lotiva".empresa_actual())
  WITH CHECK (id = "lotiva".empresa_actual());

-- Usuarios: uno mismo, y los miembros de la empresa actual.
GRANT SELECT, UPDATE ON "lotiva"."usuarios" TO lotiva_api;
CREATE POLICY usuarios_ver ON "lotiva"."usuarios" FOR SELECT TO lotiva_api
  USING (
    id = "lotiva".usuario_actual()
    OR EXISTS (
      SELECT 1 FROM "lotiva"."membresias" m
      WHERE m.usuario_id = usuarios.id
        AND m.empresa_id = "lotiva".empresa_actual()
    )
  );
CREATE POLICY usuarios_editar ON "lotiva"."usuarios" FOR UPDATE TO lotiva_api
  USING (id = "lotiva".usuario_actual())
  WITH CHECK (id = "lotiva".usuario_actual());

-- Roles y sus permisos: solo los de la empresa actual. No se borran roles.
GRANT SELECT, INSERT, UPDATE ON "lotiva"."roles" TO lotiva_api;
CREATE POLICY roles_empresa ON "lotiva"."roles" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

GRANT SELECT, INSERT, DELETE ON "lotiva"."rol_permisos" TO lotiva_api;
CREATE POLICY rol_permisos_empresa ON "lotiva"."rol_permisos" FOR ALL TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual())
  WITH CHECK (empresa_id = "lotiva".empresa_actual());

-- Auditoría: se lee y se agrega; nunca se modifica ni se borra.
GRANT SELECT, INSERT ON "lotiva"."auditoria" TO lotiva_api;
CREATE POLICY auditoria_ver ON "lotiva"."auditoria" FOR SELECT TO lotiva_api
  USING (empresa_id = "lotiva".empresa_actual());
CREATE POLICY auditoria_crear ON "lotiva"."auditoria" FOR INSERT TO lotiva_api
  WITH CHECK (
    empresa_id = "lotiva".empresa_actual()
    AND usuario_id IS NOT DISTINCT FROM "lotiva".usuario_actual()
  );
