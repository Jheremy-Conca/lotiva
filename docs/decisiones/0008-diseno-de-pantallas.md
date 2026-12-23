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

## Pendiente (siguientes partes de la tarea 7)

- 7b: pasar Usuarios, Roles, Auditoría y Empresa al nuevo diseño, con React Hook Form + Zod.
- 7c: pruebas de navegador con Playwright, también en GitHub.
