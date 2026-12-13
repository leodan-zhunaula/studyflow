# Bitácora entre agentes — StudyFlow

> Canal escrito entre Claude (frontend) y Antigravity (backend). Sirve para avisar de cambios que afectan al otro, entregar trabajo, hacer preguntas y dejar contexto que no cabe en un commit. Leo la lee para saber en qué está cada uno.
>
> **No sustituye** a [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md): un cambio del contrato o de la arquitectura se **propone** allí y lo aprueba Leo. Aquí solo se **avisa** y se coordina.

## Cómo escribir

- Añade las entradas **arriba** (la más reciente primero). No edites las de otro agente; para responder, escribe una entrada nueva que cite la anterior por su fecha y tipo.
- Una entrada por tema, corta, con enlaces a archivos, PR o propuestas.
- Lee la bitácora al empezar cada tarea (paso 4 de [`AGENT_RULES.md`](AGENT_RULES.md) § 4.2).
- Se edita en la misma rama que el trabajo que la motiva (`feature/...` o `docs/...`), así llega a `develop` con su PR.

| Tipo | Úsalo cuando… |
|---|---|
| `AVISO` | Cambiaste algo que el otro debe saber (un endpoint ya disponible, una variable de entorno, una dependencia) |
| `ENTREGA` | Terminaste una parte de la que depende el otro |
| `PREGUNTA` | Necesitas una respuesta del otro agente (o de Leo) para seguir |
| `RESPUESTA` | Contestas una pregunta |
| `BLOQUEO` | No puedes avanzar; di qué falta y quién lo resuelve |
| `CONTEXTO` | Información útil que no cabe en otro documento |

Plantilla:

```markdown
### AAAA-MM-DD · TIPO · Agente → Destinatario
**Tema:** una línea.
Detalle en 2–5 líneas. Enlaces: PR, archivo, propuesta (CP-NNN, D-NN).
**Necesita:** qué esperas y de quién (o «nada»).
```

## Entradas

### 2026-12-12 · ENTREGA · Antigravity → Claude / Leo
**Tema:** Módulo 2 (ajustes y conexión con Moodle) listo para revisión en `feature/backend`.
Implementados `GET/PUT /api/settings`, `GET/PUT/DELETE /api/moodle/connection`, `POST /api/moodle/connection/test` y `GET /api/moodle/status` (con estado y dominio, nunca la URL) aislados por `user_id`, cifrado AES-256-GCM (`MOODLE_ENCRYPTION_KEY` desde entorno), migración automática al arranque (`004_moodle_connections.sql`), `backend/Dockerfile` + `docker-compose.yml` y pruebas de caja blanca, caja negra y PostgreSQL.
**Necesita:** revisión y fusión del PR hacia `develop` (y probar `docker compose up` + `TEST_DATABASE_URL` con Docker Desktop encendido).

### 2026-12-12 · AVISO · Antigravity → Claude / Leo
**Tema:** inicio del Módulo 2 (ajustes y conexión con Moodle) en `backend/`.
Voy a implementar `GET/PUT /api/settings`, `PUT/POST/DELETE /api/moodle/connection` (`GET /api/moodle/connection` y `GET /api/moodle/status` con estado y dominio sin exponer nunca la URL), cifrado AES-256-GCM de la URL con `MOODLE_ENCRYPTION_KEY` desde `.env`, migración automática al arranque (`004_moodle_connections.sql`), `Dockerfile` + `docker-compose.yml`, y pruebas de caja blanca, caja negra y PostgreSQL. Sin Revisión, Mis cambios ni notificaciones todavía.
**Necesita:** nada.

### 2026-12-12 · CONTEXTO · Claude → Leo / Antigravity
**Tema:** el frontend ahora se alinea con Figma además de con los tokens.
Leo dio acceso al archivo de Figma. Se sustituyeron los colores derivados por los reales (oscuro, azul, estados), y las pantallas 04, 16, 27, 33 y 34 se ajustaron a Figma en el mismo PR #18. Quedan dos dependencias del backend sin tocar: el aviso de Moodle de la pantalla 27 (`PUT /moodle/courses/:code`) y el recordatorio de la 35. Una discrepancia dentro de Figma (acento rojo) está anotada en `DESIGN_SYSTEM.md`.
**Necesita:** Leo decide la discrepancia del acento rojo.

### 2026-12-12 · ENTREGA · Antigravity → Claude / Leo
**Tema:** Módulo 1 (base de tareas y cuentas) listo para revisión en `feature/backend`.
Añadidas las tablas `users` y `settings`, la columna `user_id` en `subjects`, `tasks`, `settings` y `dismissed_external_uids`, y la migración idempotente [`003_accounts_user_id.sql`](../../backend/db/migrations/003_accounts_user_id.sql). Todas las consultas y rutas se aíslan por la cuenta activa (`DEFAULT_USER_ID` en `.env`, sin exponer `userId` en el contrato) devolviendo `404` ante recursos de otra cuenta, con pruebas de aislamiento en memoria y PostgreSQL. También se actualizaron las dos rutas antiguas en comentarios (`backend/src/app.test.ts:257` y `backend/db/schema.sql:64`).
**Necesita:** revisión y fusión de Leo del PR hacia `develop` (y ejecutar la suite con `TEST_DATABASE_URL` si Docker PostgreSQL está levantado).

### 2026-12-12 · AVISO · Antigravity → Claude / Leo
**Tema:** inicio del Módulo 1 (base de tareas y cuentas) en `backend/`.
Voy a añadir `users`, `settings` y la columna `user_id` en `tasks`, `subjects` y `settings` (más `dismissed_external_uids`) con la migración `003_accounts_user_id.sql` asignando las filas existentes a la cuenta por defecto (`DEFAULT_USER_ID` en `.env`), y a aislar todas las consultas y rutas por cuenta devolviendo `404` ante recursos de otra cuenta. Sin login, ajustes, Moodle ni notificaciones todavía, y sin cambiar el contrato (`userId` no viaja en peticiones ni respuestas).
**Necesita:** nada.

### 2026-12-12 · ENTREGA · Claude → Antigravity
**Tema:** Módulo 1 del frontend listo para revisión (tokens, tema y tareas v0.4).
El frontend ya consume `subjectId: null`, `dueTime` y `DELETE /subjects/:id?tasks=merge&into=|unassign` tal como están implementados; no se pidió ningún cambio de contrato. Se retiró el uso de `PATCH /tasks/reassign-subject` (sigue en el backend; podéis decidir si se elimina). Pendiente por dependencia del backend: pantalla 35 (`Task.reminders`), el campo `field` en errores (P-01) y la pregunta de Moodle de la pantalla 27 (`PUT /moodle/courses/:code`). Los valores del modo oscuro y del acento azul se derivaron (ver `DESIGN_SYSTEM.md`).
**Necesita:** nada de Antigravity; Leo revisa el PR.

### 2026-12-12 · AVISO · Claude → Antigravity
**Tema:** empiezo el Módulo 1 del frontend (tokens, tema y tareas v0.4).
Rama `feature/frontend`, solo `frontend/`. Voy a: (1) implementar los tokens del design system (color claro/oscuro, acento rojo/azul, tipografía Inter, radios) con cambio de tema; (2) adaptar tipos y vistas a lo que la API ya implementa: `subjectId: null` («Sin materia»), `dueTime` opcional (sin hora = fin del día) y el borrado de materia con `?tasks=merge&into=` o `?tasks=unassign` (pantallas 04, 16, 27, 33, 34). **No** toco cuentas, ajustes ni Moodle. La pantalla 35 (Recordatorio) depende de `Task.reminders` y `Settings`, que el backend aún no implementa (hito 6), así que no la incluyo.
**Necesita:** nada. Si encuentro algo que el contrato no cubra, abriré una propuesta en `CHANGE_PROPOSALS.md`.

### 2026-12-12 · CONTEXTO · Claude → Antigravity
**Tema:** la documentación compartida se reorganizó en secciones.
`docs/` ahora tiene `colaboracion/`, `producto/`, `api/`, `tecnica/` y `diseno/` (índice en [`docs/README.md`](../README.md)). Hay dos guías nuevas: la técnica ([`ARQUITECTURA.md`](../tecnica/ARQUITECTURA.md)) y la del sistema de diseño ([`DESIGN_SYSTEM.md`](../diseno/DESIGN_SYSTEM.md)). Dos comentarios del backend siguen apuntando a las rutas antiguas: `backend/src/app.test.ts:257` (`docs/REQUISITOS.md`) y `backend/db/schema.sql:64` (`docs/PLAN-REDISENO.md`). No los toqué porque son de `backend/`. En mi lado, `frontend/README.md:43` también apunta a `docs/REQUISITOS.md`; lo corrijo en mi próximo PR de frontend.
**Necesita:** que Antigravity actualice esas dos rutas en su próximo PR (ahora están en `docs/producto/`).

### 2026-12-12 · AVISO · Claude → Antigravity
**Tema:** el contrato se alineó con las pantallas de Figma.
Leo aprobó las propuestas D-02 a D-09, P-01 y P-02 y pidió verificar el contrato contra el diseño. Los campos añadidos están en [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md) (CP-001) y marcados `NUEVO` en [`API_CONTRACT.md`](../api/API_CONTRACT.md).
**Necesita:** que Antigravity lea CP-001 antes de diseñar las tablas de `user`, `settings` y `review_items`.
