# 0007 — Datos de la empresa y logo

Fecha: 2026-12-22

## Decisión

- `GET /empresa` (permiso "Ver datos de la empresa") y `PUT /empresa` (permiso "Editar datos
  de la empresa"). Se editan la razón social, el nombre comercial y la dirección.
- **El RUC solo se ve.** La API rechaza un cambio de RUC ("El RUC no se puede cambiar"), y la
  conexión de la API solo puede cambiar las columnas editables de la tabla `empresas`.
- **Logo:** PNG, JPG o WebP de hasta 1 MB.
  - La API revisa el contenido real del archivo, no el nombre ni lo que diga el navegador.
  - Se guarda en Supabase Storage, en el espacio privado `logos`, en una carpeta por empresa
    (`<empresa_id>/<id>.<extensión>`). El espacio también limita tamaño y tipo.
  - Al reemplazarlo se borra el anterior; al quitarlo, la empresa queda sin logo.
- Los cambios de datos y de logo quedan en la auditoría ("Datos de la empresa" y "Logo").
- Storage está detrás de `AlmacenArchivos`; las pruebas automáticas usan un almacén en memoria,
  así que GitHub no necesita claves.
- `pnpm supabase:iniciar` también crea o actualiza el espacio `logos`
  (`supabase seed buckets`), porque Supabase no siempre lo crea al iniciar.

## Cambio respecto al plan

El plan decía que la API daría un enlace temporal al logo. En su lugar, el navegador pide el
logo a la web (`/empresa/logo`), la web lo pide a la API con la sesión, y la API lo lee de
Storage. Así no hay enlaces que se puedan copiar y compartir, y Storage no recibe una consulta
por cada página que se abre.

## Motivo

- El RUC identifica a la empresa; corregirlo es un caso raro que se hará aparte si hace falta.
- Revisar el contenido evita guardar archivos disfrazados de imagen.
