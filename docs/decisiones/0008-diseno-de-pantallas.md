# 0008 — Diseño de pantallas

Fecha: 2026-12-23

## Decisión

- **Componentes:** shadcn/ui (estilo "new-york"). Su código se copia al proyecto, en
  `apps/web/components/ui/`, y se puede ajustar. Por debajo usa Radix UI, que resuelve el
  teclado y la accesibilidad de menús y ventanas.
  - Los componentes se tomaron del repositorio oficial de shadcn/ui en GitHub (licencia MIT,
    que permite copiarlos y modificarlos). Solo se cambió
    lo necesario para pasar el lint del proyecto (sin advertencias) y se quitó un esqueleto del
    menú que no se usa.
  - `components.json` deja lista la configuración por si después se usa su herramienta.
- **Tema:** color principal azul petróleo, en modo claro y oscuro. Los colores están en
  `apps/web/app/globals.css`, en formato OKLCH, para mantener el mismo tono en los dos modos.
  - El modo lo guarda `next-themes` en el navegador; si la persona no eligió, se usa el del
    sistema. Así no hay parpadeo al cargar.
- **Marco:** menú lateral con la empresa activa, los enlaces según los permisos y la cuenta de
  la persona (con "Cerrar sesión").
  - En computadora se puede plegar, y lo recuerda.
  - En celular se abre con el botón de la barra superior y se cierra al elegir una opción.
  - La barra superior tiene el selector de empresa (si la persona pertenece a varias) y el
    botón de modo claro/oscuro.
- **Íconos:** lucide-react.
- **Pantallas de carga:** bloques grises con la forma del contenido.

## Motivo

- shadcn/ui es parte del stack aprobado. Al tener el código en el proyecto, el diseño es
  propio y no depende de los cambios de una librería cerrada.
- El menú lateral deja espacio para los módulos que vienen (clientes, productos, cotizaciones…).
- El menú oculta opciones solo por comodidad: la API sigue validando cada permiso.

## Pantallas de administración (tarea 7b)

- Las pantallas internas comparten un layout (`app/(interno)/layout.tsx`) con el menú. Al
  navegar, el menú se queda y solo el contenido muestra los bloques de carga o el error.
- **Formularios:** React Hook Form con los mismos esquemas Zod de `packages/shared`. Los errores
  se muestran junto a cada campo antes de enviar. Las acciones del servidor vuelven a validar y
  la API valida otra vez: el navegador nunca es la única revisión.
- **Confirmaciones** en ventana para desactivar a una persona, quitar el logo y cambiar
  permisos. La de permisos resume qué se agrega y qué se quita.
- **Avisos breves** (sonner) cuando algo sale bien; los errores quedan escritos en el
  formulario hasta corregirlos.
- Cada pantalla contempla carga, vacío ("Todavía no hay…", "Ningún … coincide"), error y falta
  de permiso.

## Pruebas de navegador (tarea 7c)

- Playwright, en `apps/web/e2e/`. Se corren con `pnpm test:e2e` en local y en cada PR en
  GitHub, en un paso que levanta un Supabase temporal con datos ficticios.
- Cubren: entrar y salir, menú y "Sin permiso" según el rol, invitar / cambiar rol /
  desactivar, permisos de roles, filtros de auditoría, datos y logo de la empresa, errores en
  formularios, modo oscuro, menú en celular y que una empresa no vea datos de otra.
- Corren una por una (`workers: 1`): comparten los usuarios ficticios y la empresa activa se
  guarda en el servidor.
- Cada prueba deja los datos como estaban (nombre, permisos, logo). Las personas invitadas
  quedan como `e2e-…@demo.test`, porque el sistema no borra usuarios.
- Antes de escribir, cada prueba espera a que la pantalla termine de cargar: si no, lo escrito
  se puede perder.
