# Guía técnica — StudyFlow

> Cómo está construido StudyFlow y cómo se ejecuta, para que Claude (frontend) y Antigravity (backend) trabajen sobre la misma base. Describe la rama `develop`. El alcance funcional y el estado de cada módulo están en [`PROJECT_CONTEXT.md`](../producto/PROJECT_CONTEXT.md); el contrato de la API, en [`API_CONTRACT.md`](../api/API_CONTRACT.md).
>
> Si cambias algo de lo que se describe aquí (una variable de entorno, un script, una carpeta), actualiza esta guía en el mismo PR y deja una entrada en la [bitácora](../colaboracion/BITACORA.md).

## 1. Vista general

Arquitectura **cliente-servidor**:

```
Navegador (SPA React)  ──HTTP/JSON──▶  API REST (Express)  ──SQL──▶  PostgreSQL
   frontend/  :5173        /api            backend/  :3000              :5433 (Docker)
```

- El frontend **solo** habla con el backend por la API REST. Nunca accede a la base de datos.
- En desarrollo, Vite reenvía `/api` a `http://localhost:3000` (proxy en `frontend/vite.config.ts`). Por eso el frontend no conoce la URL del backend y no hay problemas de CORS.
- Sin `DATABASE_URL`, el backend guarda los datos **en memoria** (se pierden al reiniciar). Con ella, usa PostgreSQL.

## 2. Backend (`backend/`) — responsabilidad de Antigravity

### Capas

| Carpeta (`backend/src/`) | Capa | Responsabilidad |
|---|---|---|
| `routes/` | Rutas | Asocia método + URL a un controlador. Sin lógica |
| `controllers/` | Controladores | Lee la petición, llama al servicio y responde con `sendResult` |
| `schemas/` | Validación de entradas | Esquemas **Zod** de lo que envía el cliente (tareas, materias, ajustes, conexión Moodle, reglas de curso, resolver avisos). Comprueban forma y tipos; mismos mensajes y códigos que antes |
| `services/` | Servicios | Reglas de negocio (las de forma y tipos las comprueban los esquemas). Devuelven un `Result` |
| `repositories/` | Repositorios | Acceso a datos. Dos implementaciones por entidad: en memoria y PostgreSQL, con la misma interfaz |
| `shared/result.ts` | Patrón `Result` | `ok(valor)` o `err(AppError)`: los errores esperados no se lanzan como excepciones |
| `errors/AppError.ts` | Errores | Error con `statusCode` (400, 404, 409, 502…) |
| `middlewares/errorHandler.ts` | Errores no previstos | 404 de ruta, JSON mal formado (400), cuerpo enorme (413), un `AppError` lanzado (con su `code` y `field`) y 500 genérico |
| `middlewares/queryGuard.ts`, `rateLimit.ts` | Protección de rutas | Lista blanca de parámetros de consulta (CP-003) y límite de descargas de Moodle (CP-004) |
| `jobs/completedPurge.job.ts` | Temporizador | Ejecuta una función cada hora (con temporizadores inyectables). No sabe nada de tareas: el caso de uso es `services/completedPurge.service.ts` (CP-011) |
| `services/*.rules.ts` (`reminder`, `description`, `completion`, `taskChange`, `zoned.time`) | Reglas puras | Funciones sin Express ni SQL (recordatorios `createdAt <= reminderAt <= límite`, 3 000 caracteres, 24 h, «Mis cambios», hora de pared → instante en `Settings.timezone`). El reloj llega por parámetro |
| `repositories/stats.repository.ts`, `taskChange.repository.ts` | Puertos nuevos | `IStatsRepository` y `ITaskChangeRepository`, cada uno con adaptador en memoria y PostgreSQL, inyectados en `Repositories` |
| `middlewares/ignoredFields.ts` | Compatibilidad del cuerpo (CP-009) | Descarta los campos desconocidos y los informa en `X-Ignored-Fields`; admite rutas como `reminderDelivery.extra` en ajustes |
| `services/review.service.ts`, `review.rules.ts` | Revisión v0.4 | Listar y resolver avisos, borrado automático; reglas puras (huella, similitud, qué cambió) |
| `services/course.service.ts` | Cursos de Moodle | Reglas por código de curso (D-07) |
| `services/moodle.service.ts`, `moodle.time.ts` | Sincronización | Importa tareas, decide materias y avisos; `resolveDue` lee la hora de Moodle en la zona del estudiante (CP-007) |
| `testing/backends.ts` | Pruebas | Repositorios en memoria y PostgreSQL para las pruebas de integración |
| `config/env.ts` | Configuración | Único punto que lee `process.env` |
| `db/pool.ts` | Conexión | Pool de `pg` |
| `types/` | Tipos | Entidades y DTO compartidos por las capas |

Flujo de una petición: `routes → controllers → services → repositories → (memoria | PostgreSQL)`. La respuesta de error siempre tiene la forma `{ "error": "mensaje" }` (ver contrato § 1).

### Base de datos

- `backend/db/schema.sql`: esquema completo (lo ejecuta Docker la primera vez que crea el volumen).
- `backend/db/seed.sql`: datos de ejemplo, idempotente.
- `backend/db/migrations/NNN_descripcion.sql`: migraciones idempotentes (`001` a `007`). Se aplican automáticamente al arrancar el backend cuando `DATABASE_URL` está definida (`backend/src/db/migrate.ts`), registrándose en `schema_migrations`; también pueden ejecutarse a mano con `psql`.
- Las reglas de `CLAUDE.md` sobre la BD aplican a todos: mostrar el SQL antes de ejecutarlo, y nada de `DROP`, `TRUNCATE` ni cambios de datos sin autorización de Leo.

### Variables de entorno (`backend/.env`, ejemplo en `backend/.env.example`)

| Variable | Por defecto | Para qué |
|---|---|---|
| `PORT` | `3000` | Puerto de la API |
| `FRONTEND_URL` | `http://localhost:5173` | Origen permitido por CORS |
| `NODE_ENV` | `development` | Entorno |
| `DEFAULT_USER_ID` | `00000000-0000-4000-8000-000000000001` | UUID de la cuenta activa por defecto mientras no exista inicio de sesión |
| `DATABASE_URL` | vacía (memoria) | Conexión a PostgreSQL. Con Docker: `postgres://studyflow:studyflow_dev_password@localhost:5433/studyflow_dev` |
| `MOODLE_ICAL_URL` | vacía | URL del calendario de Moodle. **Lleva el token personal:** nunca en código, respuestas ni logs |
| `MOODLE_COURSE_NAMES` | vacía | `codigo=Nombre;codigo2=Nombre 2` |
| `MOODLE_ENCRYPTION_KEY` | vacía | Clave AES-256-GCM (64 hex o 32 bytes base64) para cifrar la URL de Moodle en BD. Solo en entorno, nunca en imagen ni código |
| `TEST_DATABASE_URL` | vacía | Solo pruebas: base de PostgreSQL para las pruebas. Si falta, `npm test` la busca solo en el `.env` (`DB_*`) y crea `studyflow_test_claude` |
| `SKIP_PG_TESTS` | vacía | Solo pruebas: `true` omite **a propósito** las pruebas de PostgreSQL (queda avisado y no cuenta como verificado) |

`.env` está en `.gitignore`. Nunca se suben secretos.

## 3. Frontend (`frontend/`) — responsabilidad de Claude

| Carpeta (`frontend/src/`) | Responsabilidad |
|---|---|
| `api/` | Cliente HTTP. `client.ts` envuelve `fetch`, añade `Content-Type: application/json` y convierte cualquier fallo en un `Result` con `{ status, message }`. Un archivo por recurso: `tasks.ts`, `subjects.ts`, `moodle.ts` |
| `api/pendingBackend.ts`, `api/taskChanges.ts`, `api/notifications.ts`, `api/taskReminders.ts` | Adaptadores de endpoints del contrato: cada uno tiene la llamada real y un ejemplo con la MISMA forma; una bandera `PENDING.*` decide cuál se usa. Desde el 2026-12-17 `taskChanges`, `taskReminders` y `completedAutoDelete` están **apagadas** (API real); solo `notifications` sigue en ejemplo (hito 6). Ver la bitácora del 2026-12-17 |
| `api/mocks/`, `api/mode.ts` | Simulaciones con la forma exacta del contrato de ajustes y conexión con Moodle y el interruptor `VITE_USE_MOCKS` que las activa (apagado por defecto desde la auditoría A-06: se usa el backend real). Ver [`AJUSTES_MOODLE.md`](AJUSTES_MOODLE.md) |
| `hooks/` | Estado y llamadas a la API por recurso: `useTasks`, `useSubjects`, `useSettings`, `useMoodleConnection`, `useReview`, `useMoodleSync` |
| `settings/`, `theme/` | Tipos del contrato de ajustes y su contexto de React; lógica y hook del tema (claro/oscuro/sistema y acento rojo/azul) |
| `components/` | Pantallas y piezas de interfaz (lista, Kanban, calendario, modales, menú lateral). `components/settings/`: Configuración. `components/moodle/`: Moodle › Resumen y Revisión (ver [`REVISION_MOODLE.md`](REVISION_MOODLE.md)) |
| `demo/` | Datos de EJEMPLO de pantallas sin API (documentos y asistente). Las notificaciones usan el ejemplo de `api/mocks/` mientras `PENDING.notifications` sea `true`. Ver su `README.md` |
| `utils/` | Lógica pura y probada: fechas, calendario, tablero, archivo, resumen de Moodle, Inicio |
| `types.ts`, `viewTypes.ts` | Tipos de las entidades (deben coincidir con el contrato) y de las vistas |

- Estilos con Tailwind CSS 4 (plugin de Vite, sin `tailwind.config.js`). Los colores y medidas del rediseño salen de los tokens de [`DESIGN_SYSTEM.md`](../diseno/DESIGN_SYSTEM.md).
- Mientras un endpoint no exista, el frontend usa datos simulados con la forma exacta del contrato, marcados con `// MOCK hasta CP-NNN` (ver [`AGENT_RULES.md`](../colaboracion/AGENT_RULES.md) § 3).

## 4. Cómo ejecutar

```bash
# 1. TODO en Docker (BD + backend + frontend): http://localhost:8080
#    Inyecta MOODLE_ENCRYPTION_KEY en tu entorno o en un .env junto al compose.
MOODLE_ENCRYPTION_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))") docker compose up -d --build

# O solo la base de datos y el backend en local:
docker compose up -d db              # PostgreSQL 16 en localhost:5433
cd backend && cp .env.example .env   # descomenta DATABASE_URL y define MOODLE_ENCRYPTION_KEY
npm install && npm run dev           # http://localhost:3000/api

# 3. Frontend (otra terminal)
cd frontend && npm install && npm run dev   # http://localhost:5173
#    Para apuntar a otro backend (p. ej. de pruebas en :3999): API_PROXY=http://localhost:3999 npm run dev
```

### Todo en Docker

`docker compose up -d --build` levanta BD, backend y frontend (nginx) y la app queda en http://localhost:8080. Detalle, verificación y un bloqueo abierto del esquema en [`DOCKER.md`](DOCKER.md).

## 5. Pruebas y calidad

| Dónde | Comando | Qué cubre |
|---|---|---|
| `backend/` | `npm test` | **Toda** la suite, con memoria **y PostgreSQL real**: antes de empezar localiza (o crea) la base de pruebas con `TEST_DATABASE_URL` o `DB_*` del `.env`; si no hay PostgreSQL, **falla** en vez de omitir. Ninguna prueba se omite en silencio (`testing/pg.globalSetup.ts`, `pg.guard.test.ts`) |
| `backend/` | `SKIP_PG_TESTS=true npm test` | Solo si de verdad no tienes PostgreSQL: omite 169 pruebas a propósito y avisa en pantalla. **No verifica PostgreSQL** |
| `backend/` | `npm run test:pg` | Lo mismo con tu **PostgreSQL local** sin escribir la URL: lee `DB_*` del `.env` de la raíz y usa la base desechable `studyflow_test_claude` (ver `DOCKER.md`) |
| `docs/tecnica/auditoria/` | `node security-persistence.cjs` · `bash api-blackbox.sh` | Pruebas contra un servidor real: persistencia, CORS, migraciones y caja negra (ver `AUDITORIA_DEVELOP.md`) |
| `frontend/` | `npm test` | Componentes (Testing Library), hooks y utilidades |
| `frontend/` | `npm run lint` · `npm run build` | oxlint y comprobación de tipos con `tsc` |
| `e2e/` | `npm test` (Playwright) | **Infraestructura lista** (pila aislada: Moodle falso + backend + PostgreSQL de prueba + frontend real) y 4 pruebas de humo. Los flujos de usuario se escriben después: ver `e2e/README.md` |

Antes de abrir un PR: las pruebas de tu lado pasan y el PR explica cómo verificarlo.

## 6. Convenciones

- Código, nombres y tipos en inglés. Interfaz y comentarios en español.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`), commits pequeños.
- Fechas: `dueDate` es `YYYY-MM-DD` y `dueTime` es `HH:MM` o `null`. Los instantes (`createdAt`…) van en ISO 8601 UTC. Detalle en el contrato § 6.
- Seguridad: consultas parametrizadas, CORS limitado a `FRONTEND_URL`, el token de Moodle nunca sale del servidor.
- Git, ramas y worktrees: [`AGENT_RULES.md`](../colaboracion/AGENT_RULES.md) § 4.
