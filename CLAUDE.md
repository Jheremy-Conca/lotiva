# Lotiva (nombre provisional)

## Objetivo
ERP para empresas de insumos químicos, cosméticos, dermatológicos y gastronómicos en Perú. Empieza con una empresa y después se ofrece a otras del mismo rubro.

Nombre, diseño y código propios. No copiar otros sistemas.

El usuario define el negocio y prueba el sistema; Claude Code programa. Explicar las decisiones en palabras simples.

## Repositorio público
Todo lo que se sube aquí lo puede ver cualquiera.

- El contexto privado está en `CLAUDE.local.md`. Leerlo si existe. Nunca subirlo ni copiar su contenido en código, commits, pull requests, pruebas o documentación.
- Primer cambio del proyecto: crear `.gitignore` con `CLAUDE.local.md`, `.env`, `.env.*` (excepto `.env.example`) y `datos-privados/`. Comprobarlo con `git check-ignore`.
- No nombrar a la empresa cliente, sus clientes, sus proveedores ni sus sistemas actuales.
- Antes de cada commit, revisar que no haya claves ni datos reales. Si se sube una clave, avisar de inmediato para cambiarla.
- No agregar una licencia sin aprobación del usuario.

## Punto de partida
- Proyecto desde cero, en el repositorio `lotiva`. No depende de ningún sistema anterior.
- El nombre visible del sistema se define en una sola configuración, para poder cambiarlo.

## Stack
No cambiarlo ni agregar servicios sin aprobación.

- Lenguaje: TypeScript en modo estricto, en todo el proyecto
- Monorepo: pnpm workspaces
- Runtime: Node 26 LTS
- Backend: NestJS y Prisma
- Base de datos: PostgreSQL (Supabase)
- Login y archivos: Supabase Auth y Supabase Storage
- Tareas en segundo plano: pg-boss
- Frontend: Next.js (App Router), React, Tailwind CSS v4, shadcn/ui
- Datos y formularios: TanStack Query, TanStack Table, React Hook Form, Zod
- Zustand: solo para estado global de interfaz, si hace falta
- Pruebas: Vitest y Playwright
- Errores: Sentry, sin enviar datos personales ni secretos
- Alojamiento: Render (web, api y worker)
- CI: GitHub Actions

Usar versiones estables y compatibles entre sí, y fijarlas en el lockfile. Si una no es compatible con Node 26, avisar antes de cambiar algo.

No usar microservicios, Kubernetes, Redis ni GraphQL.

## Estructura
```
apps/
  web/       Next.js: solo interfaz
  api/       NestJS: reglas de negocio y acceso a datos
  worker/    pg-boss: PDF, facturación, correos
packages/
  shared/    esquemas Zod y tipos comunes
docs/
  decisiones/  decisiones importantes y su motivo
```

Módulos de la API: auth, empresas, clientes, productos, precios, cotizaciones, inventario, compras, facturacion, auditoria.

## Reglas de arquitectura
- Monolito modular: una sola API, un módulo por área.
- Toda regla de negocio vive en la API. Next.js no accede a las tablas ni duplica reglas.
- El navegador usa Supabase solo para iniciar sesión; los datos pasan por la API.
- La API valida permisos en cada operación. Ocultar un botón no es seguridad.
- Listados con paginación, búsqueda y filtros en el servidor.

### Varias empresas
- `empresa_id` obligatorio en toda tabla con datos de una empresa, desde el inicio.
- La empresa se obtiene de la sesión validada, nunca de un dato enviado por el navegador.
- Aislar en dos capas: filtro obligatorio en la API y RLS en PostgreSQL.
- La conexión de la API no debe saltarse RLS. Comprobarlo con pruebas.
- Los códigos y numeraciones son únicos por empresa.

### Datos
- Montos, precios y cantidades con `Decimal`, nunca `Float`. Tampoco calcularlos con `number` de JavaScript.
- Los decimales viajan como texto en la API.
- Cada monto guarda su moneda; cada cantidad, su unidad.
- Fechas con tipos de fecha reales. Momentos en UTC, mostrados en `America/Lima`.
- Los documentos emitidos guardan copia de los datos usados: cliente, descripción, precio e impuestos.
- No borrar documentos ni movimientos: se anulan, con motivo y usuario.

### Inventario
- Kardex como movimientos inmutables. Un error se corrige con otro movimiento.
- Movimiento y stock se actualizan en la misma transacción, bloqueando las filas afectadas.
- Trazabilidad por lote y vencimiento, desde el ingreso hasta la venta.
- El fraccionamiento consume un lote de origen, genera presentaciones y registra la merma.
- Repetir una misma solicitud no debe duplicar movimientos.

### Facturación
- Mediante un PSE, no con un sistema propio ante SUNAT.
- El PSE se conecta detrás de una interfaz propia, para poder cambiarlo.
- El envío lo hace el worker, con reintentos que no dupliquen comprobantes.
- Guardar el estado, el XML y la constancia de respuesta.
- No asumir tasas ni reglas tributarias: consultar la norma vigente y confirmarlas con el contador.

### Auditoría
- Registrar los cambios de precios, stock, cotizaciones, permisos y facturación.
- Guardar usuario, fecha, valor anterior y valor nuevo.

## Reglas de negocio confirmadas
- Un cliente puede tener un precio distinto para el mismo insumo: se usa el de la última cotización de ese insumo a ese cliente.
- Una cotización tiene desde 1 insumo, sin tope. La pantalla debe seguir fluida con cientos de líneas.
- El vendedor emite y envía la proforma sin aprobación previa. Se aprueba el pedido cuando el cliente acepta o paga.
- El precio de referencia de un cliente es el de su última proforma emitida.
- Editar una proforma emitida la devuelve a borrador; hay que emitirla de nuevo.
- Varios vendedores cotizan a la vez, cada uno con su propio WhatsApp.
- La empresa puede tener varios almacenes.
- El stock nunca queda negativo. La proforma no reserva stock; el pedido sí.
- Costo promedio ponderado por producto, en soles. Las compras en dólares se convierten con su tipo de cambio.
- Salida de lotes: en el despacho, primero el que vence antes; en los ajustes, primero en entrar. El sistema la propone y la persona puede cambiarla.
- Un lote vencido no sale por despacho, solo por ajuste.
- El despacho tiene dos pasos: preparado (sigue reservado; se corrige o se anula) y despachado (sale del stock y va al kardex). Orden: pedido aprobado, preparado, factura, salida.
- La merma se registra, sin límite.

## Pendiente de definir
Preguntar, no asumir. Preguntar solo lo que afecte al módulo en curso.

**Clientes y precios**
- Cómo identificar si un cliente es nuevo o existente
- Qué precio usar si nunca se le cotizó ese insumo
- Si el precio depende de la cantidad o presentación, y si vence

**Cotizaciones**
- Monedas, tipo de cambio, y precios con o sin IGV
- Vigencia, descuentos, redondeo y numeración
- Qué hacer si un insumo no está registrado o no hay stock

**Inventario**
- Unidades, presentaciones y conversiones

**Facturación y proyecto**
- Qué PSE se usará
- Nombre definitivo: revisar marca en Indecopi y dominio antes de publicarlo
- Si el ERP imprimirá etiquetas, y con qué impresora

## Orden de construcción
Un módulo a la vez. No avanzar hasta que el usuario confirme que el anterior funciona.

1. **Base:** monorepo, CI, login, empresas, usuarios, permisos y auditoría
2. **Clientes y productos:** unidades, presentaciones e importación desde Excel
3. **Precios y cotizaciones:** crear, emitir y descargar en PDF
4. **Inventario y compras:** ingresos, lotes, vencimientos, fraccionamiento y kardex
5. **Facturación:** conexión con el PSE
6. **Agente de cotizaciones por WhatsApp**
7. **Venta a otras empresas:** alta de empresas y configuración propia

Primera meta útil: crear una cotización, emitirla y descargar el PDF.

## Agente de cotizaciones (no desarrollar todavía)
- El agente consume la API; no toca la base de datos directamente.
- No envía cotizaciones sin aprobación humana.

## Interfaz
- Todo en español, con formato de fechas y montos de Perú.
- Diseño propio, claro y consistente, con componentes de shadcn/ui.
- Pensado primero para computadora; usable en celular.
- La carga de cotizaciones debe poder hacerse rápido con el teclado.
- Toda pantalla contempla carga, vacío, error y falta de permiso.
- Confirmar antes de anular o hacer algo irreversible.

## Forma de trabajo
- Responder en español, directo y breve.
- Antes de cada módulo: hacer las preguntas necesarias, presentar un plan con tablas, pantallas y pruebas, y esperar aprobación.
- Una tarea pequeña por rama y por pull request.
- No agregar funciones que no se pidieron.
- Consultar la documentación oficial de la versión instalada.
- Actualizar paquete por paquete; sin `npm update` a ciegas (ni `pnpm update`) ni `--force`.
- Anotar las decisiones importantes en `docs/decisiones/`.
- Cuando el usuario defina un pendiente, proponer su paso a reglas confirmadas.

## Pruebas
- Precios, stock, impuestos y permisos: escribir primero las pruebas, con ejemplos aprobados por el usuario.
- Probar siempre que una empresa no pueda ver ni cambiar datos de otra.
- Probar el stock con operaciones simultáneas.
- Usar PostgreSQL real en las pruebas de integración, no simulado.
- No modificar ni borrar una prueba para que pase sin explicarlo.

## Un módulo está terminado cuando
- Pasan typecheck, lint, pruebas y build.
- Las migraciones funcionan desde una base vacía.
- Los permisos y el aislamiento entre empresas están probados.
- Se explicó al usuario, en pasos simples, cómo probarlo a mano.
- El usuario confirmó que funciona.

## Seguridad y producción
- No subir secretos ni datos reales al repositorio. Mantener un `.env.example` sin valores reales.
- Usar datos ficticios en desarrollo y pruebas.
- Desarrollo, pruebas y producción con bases de datos separadas.
- Claude Code no se conecta a producción ni ejecuta migraciones allí.
- No ejecutar comandos que borren datos sin permiso explícito.
- Antes de usar datos reales: backup con restauración probada, y revisión de permisos, kardex y facturación por un programador con experiencia.

## Comandos
Usar Node 26 y pnpm 12.

- Instalar: `pnpm install`
- Desarrollar: `pnpm dev`
- Typecheck: `pnpm typecheck`
- Lint: `pnpm lint` (sin advertencias)
- Pruebas: `pnpm test`
- Build: `pnpm build`
- Formato: `pnpm format:check` / `pnpm format`
- Pruebas de integración: `pnpm test:integracion` (PostgreSQL real; borra y recrea solo la base `_pruebas`)
- Supabase local: `pnpm supabase:iniciar` / `pnpm supabase:detener`
- Migraciones: `pnpm db:migrar` (crear una nueva: `pnpm --filter @lotiva/api db:migrar:dev`)
- Rol de la API y datos ficticios: `pnpm db:rol-api`, `pnpm db:seed`
