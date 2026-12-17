# Contexto del proyecto StudyFlow

> Estado contrastado con el código de `develop` durante la coordinación del 2026-12-14. Etiquetas: `IMPLEMENTADO`, `NUEVO`, `PENDIENTE` y `POR VERIFICAR` (ver [`README.md`](../README.md)).

## 1. Qué es StudyFlow

StudyFlow es una aplicación web para estudiantes universitarios. Combina:

- un **gestor de tareas** por materias, al estilo Todoist;
- la **importación automática de entregas** desde el calendario de Moodle;
- en el futuro, un **asistente de estudio con IA** que responde con los PDFs del propio estudiante y cita documento y página.

Es un proyecto de aprendizaje y portafolio de Leo, estudiante de Ingeniería de Software. También debe serle útil en la práctica.

### Problema que resuelve
Las entregas de la universidad están repartidas entre el aula virtual (Moodle), apuntes y recordatorios personales. El estudiante pierde plazos o duplica trabajo al copiarlas a mano. StudyFlow las reúne en un solo lugar, las importa sin duplicados y avisa de lo que vence.

### Público objetivo
- **Hoy:** Leo, en uso personal.
- **Objetivo (v0.4):** otros estudiantes de su universidad, cada uno con su propia cuenta en una sola aplicación desplegada. Antes de abrirla a otros hay que hablar con TI de la universidad y publicar una política de privacidad (`PENDIENTE`).

### Objetivos del sistema
1. Gestionar tareas por materia con fecha, hora, prioridad y estado.
2. Importar las entregas de Moodle sin duplicados, con Moodle como fuente de verdad, y avisar de lo que cambia o desaparece.
3. Avisar de lo que vence: primero dentro de la app y más adelante fuera de ella.
4. Más adelante, responder preguntas sobre los PDFs del estudiante con citas.

## 2. Alcance funcional

| Módulo | Estado | Notas |
|---|---|---|
| Tareas: CRUD, completar, filtros, orden, búsqueda, lista, Kanban y calendario | `IMPLEMENTADO` | Frontend y API |
| Materias: CRUD, nombre único, color como clave y reasignación de tareas | `IMPLEMENTADO` | Frontend y API |
| Tareas «Sin materia» y hora de entrega opcional | `IMPLEMENTADO` | API y frontend admiten `subjectId: null`, `dueTime` y su edición |
| Borrar una materia con tareas: fusionar o dejar sin materia | `IMPLEMENTADO` | API y pantalla 27; reglas de curso Moodle conectadas |
| Moodle y Revisión v0.4 | `IMPLEMENTADO`, salvo la limpieza final de rutas obsoletas | Resumen, subpestañas principales y «Mis cambios» (pantalla 26: historial por versiones y «Volver a mi versión») consumen la API real (`GET /tasks/:id/changes`, `POST /tasks/:id/revert`) |
| Dashboard (Inicio) con métricas y próximas entregas | `IMPLEMENTADO` | Usa tareas y materias reales; «Completado · histórico» sale de `GET /api/stats` (no baja al borrarse las completadas a las 24 h); la tarjeta de apuntes sigue siendo demo |
| Configuración general, tema, materias y sincronización | `IMPLEMENTADO` | Perfil y seguridad aún pendientes; `syncOnOpen` se guarda pero no ejecuta sincronización |
| Notificaciones y recordatorios dentro de la app | `PARCIAL` | El recordatorio **por tarea** ya se guarda (`reminders`/`reminderAt`, con aviso anterior a la creación o posterior a la entrega bloqueado en el editor); las preferencias se guardan; el **centro de notificaciones** sigue con datos de ejemplo (hito 6, sin endpoint) |
| Recordatorios fuera de la app (navegador, correo, móvil) | `PENDIENTE` | Necesitan un proceso en segundo plano. Después del despliegue |
| Cuentas: registro, inicio de sesión, sesión expirada, contraseña, exportar y borrar mis datos | `NUEVO` | No hay autenticación; se usa `DEFAULT_USER_ID`. Pantallas 17, 18 y 29-32; hito 10 |
| Documentos (PDF) y asistente IA con citas | `PENDIENTE` | Pantallas 05 y 06 existen en el diseño, pero los hitos 11 y 12 no tienen contrato todavía. El proveedor de IA está sin decidir (no hay API key) |
| Estados de página: vacío, sin resultados, cargando y sin conexión | `IMPLEMENTADO` en los flujos principales del frontend | Pantallas 48-51 |
| Versión móvil (390 px) | `PARCIAL`, solo frontend | Existe el cajón; falta completar/verificar hojas inferiores e Inicio en móvil |

### Roles y permisos

| Rol | Estado | Puede |
|---|---|---|
| Visitante (sin sesión) | `NUEVO` | Registrarse e iniciar sesión. Nada más |
| Estudiante (con sesión) | `NUEVO` | Todo sobre **sus** datos: tareas, materias, ajustes, conexión con Moodle, revisión, notificaciones y cuenta. Nunca ve ni modifica datos de otra cuenta |
| Administrador | No existe | No hay rol de administrador en el alcance actual. Si llegara a hacer falta, va a `CHANGE_PROPOSALS.md` |

**Hoy** (`IMPLEMENTADO`) no hay cuentas: la API no tiene autenticación y todos los datos son de un único usuario implícito.

## 3. Flujos de usuario principales

1. **Primer uso**: la aplicación usa una cuenta local predeterminada; registro e inicio de sesión aún no existen. Moodle puede configurarse desde Sincronización (14).
2. **Crear una tarea** (`IMPLEMENTADO`): solo el título es obligatorio; materia, fecha y hora son opcionales. El formulario móvil 46 sigue pendiente.
3. **Organizar el trabajo** (`IMPLEMENTADO`): Tablero (02), Lista (03), Calendario (13), Inicio (01), filtros por estado/materia/prioridad, búsqueda y orden.
4. **Editar una tarea** (`IMPLEMENTADO`): el editor permite ver y editar los campos actuales. El recordatorio (35 y 60) se guarda en el servidor y no admite un aviso anterior a la creación de la tarea ni posterior a su fecha límite. «Mis cambios» (26) muestra el historial real de las tareas importadas de Moodle y permite volver a la versión propia. La descripción admite hasta 3 000 caracteres al escribirla a mano (una descripción más larga importada de Moodle no bloquea editar otro campo).
5. **Sincronizar con Moodle** (`IMPLEMENTADO`): botón, resumen y Revisión con datos reales. La opción `syncOnOpen` se guarda pero todavía no sincroniza automáticamente.
6. **Borrar una materia con tareas** (`IMPLEMENTADO`): fusión, reasignación, dejar sin materia y reglas para futuras sincronizaciones Moodle.
7. **Avisos** (`PARCIAL`): preferencias de notificación se guardan; la campana y centro (41) usan datos demo. La API de notificaciones no existe todavía.
8. **Cuenta** (`PENDIENTE`): perfil, autenticación, sesiones, exportación y borrado de datos no están implementados.

## 4. Estado del rediseño

**Implementado:** temas y tokens, navegación principal, Inicio, tareas, materias, conexión Moodle, Revisión principal, configuración y estados de red/carga/vacío en los flujos principales.

**Parcial o demo:** el centro de notificaciones usa datos ficticios (`PENDING.notifications`); documentos y asistente son demo; la sincronización automática al abrir (`syncOnOpen`) solo se guarda y no se ejecuta; la revisión móvil a 390 px está incompleta.

**Pendiente de backend:** notificaciones (hito 6), autenticación y rutas de cuenta. **Implementado el 2026-12-17 en backend y consumido por el frontend:** «Mis cambios» (historial y reversión), recordatorio por tarea (`reminders`/`reminderAt`), borrado de completadas a las 24 h con `GET /api/stats`, tope de descripción (Q-05) y zona horaria del navegador guardada en `Settings.timezone` (Q-11). Documentos e IA quedan fuera del MVP y requieren contrato y proveedor.

## 5. Arquitectura actual (`IMPLEMENTADO`)

- **Cliente-servidor.** El frontend es una SPA que solo habla con el backend mediante una API REST en JSON. Nunca accede a la base de datos.
- **Backend en capas:** rutas → controladores → servicios → repositorios.
  - Los servicios devuelven un `Result` (`ok` / `err`) en lugar de lanzar los errores esperados.
  - Los repositorios tienen dos implementaciones: en memoria (si no hay `DATABASE_URL`) y PostgreSQL.
  - La composición de dependencias se hace en `backend/src/routes/index.ts`.
- **Base de datos:** PostgreSQL 16; el backend aplica automáticamente las migraciones pendientes al arrancar con `DATABASE_URL`.
  - Esquema: `backend/db/schema.sql`.
  - Migraciones versionadas: `backend/db/migrations/00N_*.sql`.
  - Datos de ejemplo idempotentes: `backend/db/seed.sql`.
- `docker-compose.yml` levanta PostgreSQL, backend y frontend; la app se sirve en `http://localhost:8080`.
- **Frontend:** SPA React con hooks de datos y cliente HTTP.
  - Hooks de datos: tareas, materias, ajustes, Moodle, Revisión y estado del servidor.
  - Cliente HTTP único en `frontend/src/api/client.ts`, que devuelve `ApiResult`.
  - No usa librería de rutas: las vistas cambian por estado de navegación.
  - En desarrollo, Vite reenvía `/api` a `http://localhost:3000`.
- **Seguridad aplicada hoy:**
  - La URL de Moodle se cifra al guardarse en PostgreSQL; la clave vive en entorno y la URL nunca sale en respuestas ni logs.
  - La descarga del `.ics` es segura: solo `https`, no sigue redirecciones a otro sitio y tiene límites de tamaño (5 MB) y de tiempo.
  - Las consultas son parametrizadas.
  - CORS está limitado a `FRONTEND_URL`.
  - No hay autenticación todavía; la API usa una cuenta predeterminada y no se debe exponer a varias personas.

### Tecnologías

| Capa | Tecnología (versión en `package.json`) |
|---|---|
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Vitest 5 y Testing Library, oxlint |
| Backend | Node con Express 4, TypeScript 5, Zod 4, `pg` 8, `ical.js` 2.2.1, Vitest 5 y supertest |
| Base de datos | PostgreSQL 16 (imagen `postgres:16-alpine` en `docker-compose.yml`, `IMPLEMENTADO`) |
| Pruebas E2E | Playwright (`e2e/`): 4 pruebas de humo y 13 de flujos del hito (`tests/integracion-hito.spec.ts`) sobre pila aislada |
| Pendiente en la hoja de ruta | Ampliar flujos E2E (Revisión, Materias, Ajustes, móvil), GitHub Actions (CI), autenticación, AWS |

### Estructura del repositorio

```
studyflow/
├── backend/
│   ├── db/            schema.sql, seed.sql, migrations/
│   ├── fixtures/      calendarios .ics de prueba
│   └── src/           routes/ controllers/ services/ repositories/ schemas/ middlewares/ types/ errors/ shared/ config/ db/
├── frontend/
│   └── src/           api/ components/ hooks/ settings/ utils/ types.ts viewTypes.ts App.tsx
├── e2e/               pruebas E2E con Playwright y pila aislada
├── docs/              colaboracion/ producto/ api/ tecnica/ diseno/ (índice en docs/README.md)
├── docker-compose.yml PostgreSQL, backend y frontend
├── CLAUDE.md          contexto y hoja de ruta (para agentes)
└── README.md          visión y hoja de ruta
```

## 6. Objetivos de la evolución actual

1. Completar un flujo vertical a la vez: backend, frontend e integración antes de abrir el siguiente hito.
2. Mantener el contrato de [`API_CONTRACT.md`](../api/API_CONTRACT.md) como única fuente de verdad entre ambos.
3. Integrar por Pull Request en `develop` y después en `main`. Leo revisa y fusiona.
4. El frontend empieza a consumir una función nueva cuando la API del backend está integrada en `develop` y Leo sincroniza su worktree (ver `PLAN-REDISENO.md` § 3).

## 7. Restricciones y decisiones importantes

| Decisión | Estado | Fuente |
|---|---|---|
| Español en la interfaz y los comentarios. Inglés en código, nombres y tipos | `IMPLEMENTADO` | `CLAUDE.md` |
| Arquitectura simple: sin microservicios ni Kubernetes | `IMPLEMENTADO` | `CLAUDE.md` |
| La URL de Moodle nunca se devuelve ni aparece en logs | `IMPLEMENTADO` | `REQUISITOS.md` § v0.4 · 2 |
| Moodle es la fuente de verdad en título, descripción, fecha y materia; prioridad y «completada» son del estudiante | `IMPLEMENTADO` | `REQUISITOS.md` |
| `subject_id` NULL = «Sin materia»; `due_date DATE` + `due_time TIME` opcional | `IMPLEMENTADO` | `PLAN-REDISENO.md` § 4 |
| `user_id` y aislamiento por la cuenta activa | `IMPLEMENTADO`; autenticación aún pendiente | `backend/db/migrations/003_accounts_user_id.sql` |
| Autenticación con correo y contraseña (bcrypt) y cookie de sesión `httpOnly` | `NUEVO`; decidido en `REQUISITOS.md`. Sesión en tabla de PostgreSQL (D-02, aprobado) | `REQUISITOS.md` § v0.4 · 1 |
| Expiración de la sesión tras 7 días sin actividad | `NUEVO` (aprobado con D-02) | Figma 32 |
| Borrar todos mis datos pide la contraseña, no la palabra BORRAR | `NUEVO` | Figma 18, `REQUISITOS.md` § v0.4 · 6 |
| Costo cero o mínimo durante el desarrollo; sin API key de IA | Vigente | `REQUISITOS.md` |

### Inconsistencias detectadas (para Leo)

1. **Ramas de trabajo.** `feature/frontend` y `feature/backend` no existen en GitHub; solo existen `main`, `develop` y `claude/project-thread-uogj0g`. Pueden existir solo en los worktrees locales (`POR VERIFICAR`).
2. **`CLAUDE.md` y `README.md` contradecían el nuevo reparto** (Claude construía todo en ramas `feat/...`) y su hoja de ruta daba como pendientes Docker Compose y la regla de sincronización v0.2, que ya están hechas. **Corregido** en la segunda pasada del PR #15, a petición del propietario (D-01).
3. **La pantalla 14 mostraba la URL de Moodle enmascarada**, aunque ningún endpoint la devuelve. **Corregido en Figma:** muestra solo el dominio (`MoodleConnection.domain`) y añade «Cambiar URL» y «Desconectar». También se corrigieron las pantallas 04 (faltaba la hora) y 16 (texto sobre «Sin materia»). Detalle en [`DESIGN_SYSTEM.md`](../diseno/DESIGN_SYSTEM.md) § 6.
4. **Tipos del frontend.** Estaba desfasado (`subjectId: string`, sin `dueTime`). **Resuelto:** `frontend/src/types.ts` declara `subjectId: string | null`, `dueTime`, `reminders`, `reminderAt` y `hasLocalChanges`.
5. **Zona horaria.** El perfil (17 y 32) tiene un campo «Zona horaria», con «America/Guayaquil» como ejemplo. Con la hora de entrega, «vencida» y los recordatorios dependen de ella, pero hoy no se guarda en ningún sitio. **Resuelto:** `settings.timezone` con `America/Guayaquil` por defecto (D-03, aprobado; ver `API_CONTRACT.md` § 6.3). El frontend envía la zona del navegador con `PUT /api/settings` al abrir si difiere (Q-11); aún no hay un control de zona en Configuración.
6. **Contrato frente al diseño.** Se comparó cada pantalla de Figma con el contrato. Los campos que faltaban se añadieron (CP-001, aprobado). Queda `POR VERIFICAR` de dónde sale el enlace «Abrir en Moodle» (`Task.externalUrl`) hasta probar con un `.ics` real.
