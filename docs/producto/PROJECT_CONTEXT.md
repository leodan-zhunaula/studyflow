# Contexto del proyecto StudyFlow

> Estado verificado sobre la rama `develop` (commit `aa91db6`, 12 dic 2026). Etiquetas: `IMPLEMENTADO`, `NUEVO`, `PENDIENTE` y `POR VERIFICAR` (ver [`README.md`](../README.md)).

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
| Tareas «Sin materia» y hora de entrega opcional | `IMPLEMENTADO` en la API, `NUEVO` en el frontend | PR #14. El frontend actual todavía exige materia y no muestra la hora |
| Borrar una materia con tareas: fusionar o dejar sin materia | `IMPLEMENTADO` en la API, `NUEVO` en el frontend | El frontend actual solo reasigna |
| Moodle: importar el `.ics` con un botón, actualizar lo importado, lápidas y archivo de 2 días con Confirmar | `IMPLEMENTADO` | Modelo v0.2. El rediseño lo reemplaza por Revisión (v0.4) |
| Moodle v0.4: URL cifrada por cuenta, Revisión con subpestañas, duplicados por huella y similitud, «Mis cambios», borrado automático y sincronizar al abrir | URL cifrada: `IMPLEMENTADO`. Revisión (Ya no está, Duplicado, Cambió, Volvió, Materias), huella, similitud, reglas por curso y borrado automático: `IMPLEMENTADO` en la API (2026-12-14), frontend `NUEVO`. hora de Moodle en la zona del estudiante (CP-007) y archivo v0.2 pasado a Revisión (CP-006, endpoints obsoletos hasta que el frontend los deje): `IMPLEMENTADO` en la API. «Mis cambios» (hito 5): `NUEVO` | Reglas en `REQUISITOS.md` § Reglas v0.4 · 2 y 5 |
| Dashboard (Inicio) con métricas, próximas entregas y progreso por materia | `NUEVO` | Pantallas 01 y 53. Hoy solo existe la barra de métricas en Tareas |
| Configuración: perfil, general, tema, materias, sincronización y notificaciones | `NUEVO` | Pantallas 14–20, 28 y 32 |
| Notificaciones y recordatorios dentro de la app | `NUEVO` | Pantallas 20, 35 y 41 |
| Recordatorios fuera de la app (navegador, correo, móvil) | `PENDIENTE` | Necesitan un proceso en segundo plano. Después del despliegue |
| Cuentas: registro, inicio de sesión, sesión expirada, contraseña, exportar y borrar mis datos | `NUEVO` | Pantallas 17, 18 y 29–32. Hito 10 de la hoja de ruta |
| Documentos (PDF) y asistente IA con citas | `PENDIENTE` | Pantallas 05 y 06 existen en el diseño, pero los hitos 11 y 12 no tienen contrato todavía. El proveedor de IA está sin decidir (no hay API key) |
| Estados de página: vacío, sin resultados, cargando y sin conexión | `NUEVO`, solo frontend | Pantallas 48–51 |
| Versión móvil (390 px): navegación en cajón, hojas inferiores y botones de 44 px | `NUEVO`, solo frontend | Pantallas 09 y 45–47, 52, 53 |

### Roles y permisos

| Rol | Estado | Puede |
|---|---|---|
| Visitante (sin sesión) | `NUEVO` | Registrarse e iniciar sesión. Nada más |
| Estudiante (con sesión) | `NUEVO` | Todo sobre **sus** datos: tareas, materias, ajustes, conexión con Moodle, revisión, notificaciones y cuenta. Nunca ve ni modifica datos de otra cuenta |
| Administrador | No existe | No hay rol de administrador en el alcance actual. Si llegara a hacer falta, va a `CHANGE_PROPOSALS.md` |

**Hoy** (`IMPLEMENTADO`) no hay cuentas: la API no tiene autenticación y todos los datos son de un único usuario implícito.

## 3. Flujos de usuario principales

1. **Primer uso** (`NUEVO`): crear una cuenta (30), ver Tareas vacía (48) y elegir entre crear la primera tarea o conectar Moodle (36). Configuración → Sincronización (14) permite pegar la URL, probarla y sincronizar.
2. **Crear una tarea** (`IMPLEMENTADO`; mínima es `NUEVO`): «Nueva tarea» (04 y 33; en móvil, la hoja inferior 46). Solo el título es obligatorio. Fecha y hora se eligen en 11, y la materia se elige o se crea en 12.
3. **Organizar el trabajo** (`IMPLEMENTADO`): Tareas en Tablero (02), Lista (03) o Calendario (13), con filtros Pendientes / Hoy / Próximas / Vencidas / Completadas, filtro por materia y prioridad, orden y búsqueda. La lista con tareas sin materia y sin fecha es `NUEVO` (34).
4. **Editar una tarea** (`IMPLEMENTADO`): ventana de detalle y edición (10). El recordatorio por tarea es `NUEVO` (35). En las importadas, «Mis cambios» es `NUEVO` (26).
5. **Sincronizar con Moodle**: hoy (`IMPLEMENTADO`) se pulsa «Sincronizar ahora» y aparece un resumen. En el rediseño (`NUEVO`) también se sincroniza al abrir la app. El Resumen (07) muestra métricas y el último resultado, y Revisión (22–25, 38–40) tiene subpestañas y contador en el sidebar. Si falla, aparece el estado de error (37).
6. **Borrar una materia con tareas** (27): una ventana ofrece Fusionar, Reasignar tarea por tarea, Dejar sin materia o Cancelar. La API está `IMPLEMENTADO` y la ventana nueva es `NUEVO`.
7. **Avisos** (`NUEVO`): centro de notificaciones junto a la campana (41) y preferencias en Configuración → Notificaciones (20).
8. **Cuenta** (`NUEVO`): perfil (17), seguridad y sesión (32), sesión expirada (31), exportar mis datos y borrar todos mis datos pidiendo la contraseña (18).

## 4. Qué cambia con el rediseño (resumen)

Cambios de **interfaz**, todos `NUEVO`:
- Tema claro y oscuro, acento Rojo o Azul y tokens de diseño (colores, radios, espaciados y tipografía Inter). Sustituyen al tema oscuro "glass" actual (`frontend/src/index.css`).
- Sidebar con Inicio, Tareas, Documentos, Asistente IA, Moodle (con contador de Revisión), Materias, notificaciones y perfil.
- Componentes del sistema de diseño, documentados en Figma → Componentes.
- Estados de página y versión móvil.

Cambios **funcionales** que necesitan backend (detalle en [`API_CONTRACT.md`](../api/API_CONTRACT.md)):
- Cuentas y aislamiento de datos por `user_id`.
- Ajustes por cuenta: general, sincronización, notificaciones y perfil.
- Conexión con Moodle por cuenta, con la URL cifrada y de solo escritura.
- Revisión v0.4 y «Mis cambios», que reemplazan el archivo de 2 días.
- Notificaciones y recordatorios dentro de la app.
- Ya hecho en la API (PR #14): «Sin materia», hora opcional, fusionar o dejar sin materia.

## 5. Arquitectura actual (`IMPLEMENTADO`)

- **Cliente-servidor.** El frontend es una SPA que solo habla con el backend mediante una API REST en JSON. Nunca accede a la base de datos.
- **Backend en capas:** rutas → controladores → servicios → repositorios.
  - Los servicios devuelven un `Result` (`ok` / `err`) en lugar de lanzar los errores esperados.
  - Los repositorios tienen dos implementaciones: en memoria (si no hay `DATABASE_URL`) y PostgreSQL.
  - La composición de dependencias se hace en `backend/src/routes/index.ts`.
- **Base de datos:** PostgreSQL 16.
  - Esquema: `backend/db/schema.sql`.
  - Migraciones manuales: `backend/db/migrations/00N_*.sql`.
  - Datos de ejemplo idempotentes: `backend/db/seed.sql`.
  - Para desarrollo, `docker-compose.yml` levanta solo la BD en el puerto 5433.
- **Frontend:** React con estado local y hooks.
  - Hooks de datos: `useTasks` y `useSubjects`.
  - Cliente HTTP único en `frontend/src/api/client.ts`, que devuelve `ApiResult`.
  - No usa librería de rutas: las vistas cambian por estado (`DisplayMode`: board, calendar, list, moodle).
  - En desarrollo, Vite reenvía `/api` a `http://localhost:3000`.
- **Seguridad aplicada hoy:**
  - La URL de Moodle (lleva el token personal) solo vive en `.env` y nunca sale en respuestas ni logs.
  - La descarga del `.ics` es segura: solo `https`, no sigue redirecciones a otro sitio y tiene límites de tamaño (5 MB) y de tiempo.
  - Las consultas son parametrizadas.
  - CORS está limitado a `FRONTEND_URL`.

### Tecnologías

| Capa | Tecnología (versión en `package.json`) |
|---|---|
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4, Vitest 5 y Testing Library, oxlint |
| Backend | Node con Express 4, TypeScript 5, `pg` 8, `ical.js` 2.2.1, Vitest 5 y supertest |
| Base de datos | PostgreSQL 16 (imagen `postgres:16-alpine` en `docker-compose.yml`, `IMPLEMENTADO`) |
| Pendiente en la hoja de ruta | Playwright (E2E), GitHub Actions (CI), autenticación, AWS |

### Estructura del repositorio

```
studyflow/
├── backend/
│   ├── db/            schema.sql, seed.sql, migrations/
│   ├── fixtures/      calendarios .ics de prueba
│   └── src/           routes/ controllers/ services/ repositories/ types/ errors/ shared/ config/ db/
├── frontend/
│   └── src/           api/ components/ hooks/ utils/ types.ts viewTypes.ts App.tsx
├── docs/              colaboracion/ producto/ api/ tecnica/ diseno/ (índice en docs/README.md)
├── docker-compose.yml PostgreSQL para desarrollo
├── CLAUDE.md          contexto y hoja de ruta (para agentes)
└── README.md          visión y hoja de ruta
```

## 6. Objetivos de la evolución actual

1. Llevar el rediseño de Figma al frontend (Claude) y las funciones nuevas a la API (Antigravity) en paralelo, sin romper la integración.
2. Mantener el contrato de [`API_CONTRACT.md`](../api/API_CONTRACT.md) como única fuente de verdad entre ambos.
3. Integrar por Pull Request en `develop` y después en `main`. Leo revisa y fusiona.
4. Trabajar en paralelo: la integración depende de contratos estables, no de que un agente termine antes que el otro (ver `PLAN-REDISENO.md` § 3).

## 7. Restricciones y decisiones importantes

| Decisión | Estado | Fuente |
|---|---|---|
| Español en la interfaz y los comentarios. Inglés en código, nombres y tipos | `IMPLEMENTADO` | `CLAUDE.md` |
| Arquitectura simple: sin microservicios ni Kubernetes | `IMPLEMENTADO` | `CLAUDE.md` |
| La URL de Moodle nunca se devuelve ni aparece en logs | `IMPLEMENTADO` | `REQUISITOS.md` § v0.4 · 2 |
| Moodle es la fuente de verdad en título, descripción, fecha y materia; prioridad y «completada» son del estudiante | `IMPLEMENTADO` | `REQUISITOS.md` |
| `subject_id` NULL = «Sin materia»; `due_date DATE` + `due_time TIME` opcional | `IMPLEMENTADO` | `PLAN-REDISENO.md` § 4 |
| `user_id` en todas las tablas desde el siguiente hito, aunque solo exista una cuenta | `NUEVO` | `REQUISITOS.md` § v0.4 · 1 |
| Autenticación con correo y contraseña (bcrypt) y cookie de sesión `httpOnly` | `NUEVO`; decidido en `REQUISITOS.md`. Sesión en tabla de PostgreSQL (D-02, aprobado) | `REQUISITOS.md` § v0.4 · 1 |
| Expiración de la sesión tras 7 días sin actividad | `NUEVO` (aprobado con D-02) | Figma 32 |
| Borrar todos mis datos pide la contraseña, no la palabra BORRAR | `NUEVO` | Figma 18, `REQUISITOS.md` § v0.4 · 6 |
| Costo cero o mínimo durante el desarrollo; sin API key de IA | Vigente | `REQUISITOS.md` |

### Inconsistencias detectadas (para Leo)

1. **Ramas de trabajo.** `feature/frontend` y `feature/backend` no existen en GitHub; solo existen `main`, `develop` y `claude/project-thread-uogj0g`. Pueden existir solo en los worktrees locales (`POR VERIFICAR`).
2. **`CLAUDE.md` y `README.md` contradecían el nuevo reparto** (Claude construía todo en ramas `feat/...`) y su hoja de ruta daba como pendientes Docker Compose y la regla de sincronización v0.2, que ya están hechas. **Corregido** en la segunda pasada del PR #15, a petición del propietario (D-01).
3. **La pantalla 14 mostraba la URL de Moodle enmascarada**, aunque ningún endpoint la devuelve. **Corregido en Figma:** muestra solo el dominio (`MoodleConnection.domain`) y añade «Cambiar URL» y «Desconectar». También se corrigieron las pantallas 04 (faltaba la hora) y 16 (texto sobre «Sin materia»). Detalle en [`DESIGN_SYSTEM.md`](../diseno/DESIGN_SYSTEM.md) § 6.
4. **Tipos del frontend.** `frontend/src/types.ts` declara `subjectId: string` y no tiene `dueTime`. La API ya puede devolver `subjectId: null` y `dueTime`. Debe resolverlo el frontend al adoptar el rediseño.
5. **Zona horaria.** El perfil (17 y 32) tiene un campo «Zona horaria», con «America/Guayaquil» como ejemplo. Con la hora de entrega, «vencida» y los recordatorios dependen de ella, pero hoy no se guarda en ningún sitio. **Resuelto:** `settings.timezone` con `America/Guayaquil` por defecto (D-03, aprobado; ver `API_CONTRACT.md` § 6.3).
6. **Contrato frente al diseño.** Se comparó cada pantalla de Figma con el contrato. Los campos que faltaban se añadieron (CP-001, aprobado). Queda `POR VERIFICAR` de dónde sale el enlace «Abrir en Moodle» (`Task.externalUrl`) hasta probar con un `.ics` real.
