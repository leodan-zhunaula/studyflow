# Docker: base de datos, backend y frontend

`docker compose up -d --build` levanta los tres servicios. Verificado de cero (volumen vacío) el 2026-12-13 en la [auditoría de `develop`](AUDITORIA_DEVELOP.md): `db`, `backend` y `frontend` quedan `healthy`, las migraciones se aplican y los datos sobreviven a `restart` y a `down` + `up`.

## Servicios

| Servicio | Imagen | Puerto del equipo | Qué hace |
|---|---|---|---|
| `db` | `postgres:16-alpine` | 5433 | PostgreSQL con `backend/db/schema.sql` y `seed.sql` (solo la primera vez que crea el volumen) |
| `backend` | `backend/Dockerfile` (de Antigravity) | 3000 | API REST (`node dist/server.js`). Necesita `MOODLE_ENCRYPTION_KEY` para la conexión con Moodle |
| `frontend` | `frontend/Dockerfile` (Node para compilar, nginx para servir) | **8080** | La app compilada; reenvía `/api` al backend |

Abre **http://localhost:8080**. El navegador solo habla con el frontend; nginx reenvía `/api` al backend (igual que el proxy de Vite en desarrollo), así que no hace falta CORS y la cookie de sesión futura será del mismo origen (`API_CONTRACT.md` § 1.1).

## Qué cambió y por qué

| Archivo | Cambio |
|---|---|
| `frontend/Dockerfile` (nuevo) | Dos etapas: `npm ci` + `npm run build` y nginx con `dist/`. Recibe `VITE_USE_MOCKS` como argumento de construcción |
| `frontend/nginx.conf` (nuevo) | Sirve la SPA (cualquier ruta devuelve `index.html`), cachea `/assets/` un año y reenvía `/api/` a `backend:3000`. Resuelve el nombre del backend en cada petición: si el backend aún no arrancó, nginx no falla al iniciar (responde 502 hasta que vuelva) |
| `frontend/.dockerignore` (nuevo) | Evita copiar `node_modules`, `dist` y `.env` a la imagen |
| `docker-compose.yml` | Añade `frontend`, y al `backend` (que Antigravity definió con su propio Dockerfile) una comprobación de salud para que el frontend espere (`db` sano → `backend` sano → `frontend`). El servicio `db` no cambia |

El `backend` usa **su propio `backend/Dockerfile`** (el compose ya no lleva uno en línea, como en la primera versión de este módulo).

## Primera vez

```
cp .env.example .env            # y pega en MOODLE_ENCRYPTION_KEY una clave generada:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Sin la clave la app arranca, pero conectar Moodle responde 503 (el backend lo avisa al arrancar). `.env` está en `.gitignore`.

## Comandos

```
docker compose up -d --build   # todo → http://localhost:8080
docker compose up -d db        # solo la BD (flujo de desarrollo con `npm run dev`)
docker compose logs -f backend # registros de un servicio
docker compose down            # apaga, conserva los datos
```

No uses `docker compose down -v` en el proyecto de desarrollo: borra el volumen de PostgreSQL. Limita ese comando a un proyecto de pruebas desechable y aislado.

**Cambio de hábito:** antes `docker compose up -d` levantaba solo la BD. Ahora levanta todo; para desarrollar con recarga al guardar usa `docker compose up -d db` y `npm run dev` en `backend/` y `frontend/`.

## Aplicar migraciones nuevas a la BD local sin perder datos

Las migraciones (`backend/db/migrations/`) las aplica **el backend al arrancar**, no Docker: basta con **reconstruir y reiniciar solo el backend**. La BD, su volumen (`studyflow_studyflow_pgdata`) y el frontend no se tocan. Receta usada el 2026-12-14 para las migraciones 005–007:

```bash
# 1. Copia de seguridad ANTES (solo lectura sobre la BD):
docker exec studyflow-db pg_dump -U studyflow -d studyflow_dev > backup-antes.sql

# 2. Reconstruir solo el backend con el código de ESTA carpeta. El nombre del proyecto (-p) debe ser el
#    del stack en marcha (`studyflow`) para que Compose actualice los contenedores y no cree duplicados;
#    --env-file reutiliza el .env de la carpeta principal (lleva MOODLE_ENCRYPTION_KEY: sin ella las URL
#    de Moodle ya guardadas no se podrían descifrar); --no-deps deja la BD y el frontend como están.
docker compose -p studyflow --project-directory . --env-file ../studyflow/.env up -d --build --no-deps backend

# 3. Comprobar: contenedor healthy y migraciones registradas
docker exec studyflow-db psql -U studyflow -d studyflow_dev -tAc "select filename from schema_migrations order by 1"
```

Cómo saber el proyecto y la carpeta de un stack en marcha: `docker inspect studyflow-backend --format '{{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.project.working_dir"}}'`. **No uses `docker compose down -v`**: borra el volumen con tus datos.

## Pruebas con el PostgreSQL instalado en tu equipo (sin Docker)

Las pruebas contra PostgreSQL **no se omiten**: `npm test` busca solo una base (la de `TEST_DATABASE_URL` o la de `DB_*` del `.env`) y, si no hay PostgreSQL, **falla con un mensaje**. Con Docker apagado usa el PostgreSQL local:

1. En la **raíz del repositorio** crea un `.env` (git lo ignora) con `DB_HOST`, `DB_PORT`, `DB_USER` y `DB_PASSWORD` de tu servidor. El usuario debe poder crear bases. Ver `.env.example`.
2. `cd backend && npm test` (o `npm run test:pg`) crea (si no existe) la base **desechable** `studyflow_test_claude`, corre toda la suite y deja cada archivo de pruebas en su propio esquema temporal, que se borra al terminar. `npm run test:pg -- --drop` borra además la base. Resultado del 2026-12-15 con PostgreSQL 18.6: **779/779**, ninguna omitida.
3. Persistencia y seguridad contra un servidor real: `node docs/tecnica/auditoria/security-persistence.cjs --local` (57 comprobaciones; usa `studyflow_test_persist` y la borra). «Reiniciar la BD» se simula **cortando todas las conexiones** (`pg_terminate_backend`): reiniciar el servicio de Windows exige administrador.
4. Si trabajas con la base de un contenedor (p. ej. `docker-compose.qa.yml`), define `TEST_DATABASE_URL=postgres://…` y `npm test` la usa tal cual (solo comprueba que responde). Omitir a propósito: `SKIP_PG_TESTS=true npm test` (avisa y **no verifica** PostgreSQL).
5. E2E: `e2e/` usa la base `studyflow_test_e2e` (ver `e2e/README.md`).

**Reglas de seguridad de estos scripts:** solo crean y borran bases llamadas `studyflow_test_*`; nunca tocan `studyflow_dev` ni otras; las credenciales no se imprimen. Si el `.env` de la raíz de `develop` ya tiene `DB_*`, funcionan igual tras sincronizar.

**Hallazgo con PostgreSQL 18:** `ON DELETE RESTRICT` informa el código `23001` (antes `23503`). Borrar una materia con tareas daba 500; ahora da 409 (corregido en `pg.subject.repository.ts`). Las pruebas de Docker usan PostgreSQL 16: probar con las dos versiones evita sorpresas.

## Ejecutar la app contra tu PostgreSQL local (sin Docker)

El backend **solo lee `DATABASE_URL`**. Las variables `DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME` del `.env` las usan **únicamente las pruebas**. Si arrancas `npm run dev` sin `DATABASE_URL`, el log dirá «Datos en memoria» y nada se guarda en PostgreSQL.

1. Comprueba el puerto real: PostgreSQL usa **5432** por defecto (**3306 es MySQL**). Un `DB_PORT` equivocado produce `ECONNREFUSED` en las pruebas.
2. En `backend/.env` (git lo ignora) define `DATABASE_URL=postgres://USUARIO:CLAVE@localhost:5432/studyflow_dev` (codifica con %XX los caracteres especiales de la clave) y `MOODLE_ENCRYPTION_KEY` (64 hex; ver `.env.example`).
3. `cd backend && npm run dev`. El log debe decir **«Migraciones aplicadas»** (o ninguna pendiente) y **«Datos en PostgreSQL»**. Las migraciones 001–009 son idempotentes y asignan las filas antiguas a la cuenta por defecto.
4. `MOODLE_ICAL_URL` en el `.env` permite `POST /api/moodle/sync`: repetirla no duplica (la segunda vez todo es «skipped»).

**Verificado el 2026-12-17** en PostgreSQL 18 (localhost:5432, `studyflow_dev`): migraciones 001–009, sincronización con el Moodle real (18 eventos, 4 materias), botón «Sincronizar Moodle» del frontend en modo real (`VITE_USE_MOCKS=false`) y alta/lectura/borrado de una tarea vía el proxy de Vite. Pruebas: backend 1042/1042, frontend 793/793, `tsc`, `oxlint` y `vite build` sin errores.

## ⚠ Migraciones 008 y 009: las tareas completadas empiezan a borrarse a las 24 h

Al reconstruir el backend con este código se aplican la **008** (recordatorios, `completed_at`, contador `account_stats`) y la **009** (`task_changes`, «Mis cambios»). Efecto sobre **tus datos reales** (CP-011, aprobado por Leo):
- Las tareas que **ya estén completadas** reciben `completed_at` = la hora de la migración (24 h de gracia). **24 horas después, el trabajo programado las borra** (si son de Moodle, queda su lápida).
- `completedTotal` arranca con cuántas hay completadas, y **no baja** al borrarlas.
- Si no quieres que se borren, desmárcalas antes de que pasen las 24 h.
- La migración no borra nada por sí misma; lo hace el job (cada hora y al arrancar). Haz una copia antes (`pg_dump`), como en la sección anterior.

## `VITE_USE_MOCKS`

Desde la auditoría del 2026-12-13 (A-06) el frontend usa **el backend real** por defecto: se comprobó que `GET/PUT /api/settings` y `/api/moodle/...` responden con la forma del contrato. Los datos simulados (`frontend/src/api/mocks/`) solo se activan con `VITE_USE_MOCKS=true`, para maquetar sin backend. Vite escribe las variables `VITE_*` en el JavaScript **al compilar**, no al arrancar el contenedor: tras cambiarla hay que reconstruir (`docker compose up -d --build`).

## Verificación (2026-12-12)

Probado con un nombre de proyecto distinto (`-p studyflow-verify`) y contenedores aparte, para no tocar el contenedor `studyflow-db` ni los datos que ya existían en el equipo.

| Comprobación | Resultado |
|---|---|
| Las dos imágenes se construyen | Correcto |
| `docker compose config` valida el archivo | Correcto |
| El frontend responde en `:8080` y devuelve `index.html` | Correcto (200) |
| Una ruta inexistente (`/configuracion/x`) cae en `index.html` | Correcto (SPA) |
| `/api/health` y `/api/subjects` a través de nginx llegan al backend | Correcto |
| `/assets/*.js` con caché de un año; un asset inexistente da 404 | Correcto |
| La app se ve y carga las tareas desde `http://localhost:8080` | Correcto |
| **`db` + `backend` con PostgreSQL en una BD vacía** | **El defecto A-01 se corrigió el 2026-12-13**; la comprobación de 2026-12-12 se conserva abajo como historial |

### Bloqueo encontrado en el backend — **resuelto el 2026-12-13** (auditoría A-01)

Se conserva como historial. La restricción de tabla se llama ahora `settings_auto_delete_requires_days` en `schema.sql` y en la migración 003.

**Síntoma histórico (corregido):** `backend/db/schema.sql` fallaba en una base de datos nueva y la inicialización se abortaba tras crear solo `users`:

```
psql:/docker-entrypoint-initdb.d/01-schema.sql:57: ERROR:  check constraint "settings_auto_delete_days_check" already exists
```

La causa era que el `CHECK` de columna y el `CHECK` de tabla compartían nombre. Se corrigió usando `settings_auto_delete_requires_days` tanto en el esquema completo como en la migración. No hace falta borrar ni recrear un volumen para aplicar esa corrección: el backend aplica migraciones al arrancar.

Para comprobar el resto de la cadena se levantó el backend **en memoria** (sin `DATABASE_URL`) solo durante la prueba.

### Si la BD se quedó a medias

Si un script de `docker-entrypoint-initdb.d` falla, PostgreSQL no vuelve a ejecutar la inicialización al reiniciar porque el volumen ya existe. **No ejecutes `docker compose down -v` sobre el proyecto de desarrollo:** elimina el volumen y los datos. Inspecciona primero `docker compose logs db` y `schema_migrations`; para ensayar una inicialización limpia usa un proyecto de pruebas con nombre y volumen propios, como el descrito en `docs/tecnica/auditoria/docker-compose.qa.yml`.
