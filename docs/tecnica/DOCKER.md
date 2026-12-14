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
docker compose down -v         # apaga y borra los datos
```

**Cambio de hábito:** antes `docker compose up -d` levantaba solo la BD. Ahora levanta todo; para desarrollar con recarga al guardar usa `docker compose up -d db` y `npm run dev` en `backend/` y `frontend/`.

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
| **`db` + `backend` con PostgreSQL en una BD vacía** | **Falla — ver abajo** |

### Bloqueo encontrado en el backend — **resuelto el 2026-12-13** (auditoría A-01)

Se conserva como historial. La restricción de tabla se llama ahora `settings_auto_delete_requires_days`.

`backend/db/schema.sql` **falla en una base de datos nueva** y la inicialización se aborta tras crear solo `users`:

```
psql:/docker-entrypoint-initdb.d/01-schema.sql:57: ERROR:  check constraint "settings_auto_delete_days_check" already exists
```

Causa probable: en `CREATE TABLE settings`, la columna `auto_delete_days INTEGER CHECK (...)` recibe de PostgreSQL el nombre automático `settings_auto_delete_days_check`, y la restricción de tabla `CONSTRAINT settings_auto_delete_days_check CHECK (...)` (línea 54) usa **el mismo nombre**. Solución sugerida para Antigravity: renombrar la restricción de tabla (por ejemplo `settings_auto_delete_requires_days`), aquí y en `migrations/003_accounts_user_id.sql:67`. Sin esa corrección, `docker compose up` con PostgreSQL no llega a un backend sano en una máquina sin datos previos.

Para comprobar el resto de la cadena se levantó el backend **en memoria** (sin `DATABASE_URL`) solo durante la prueba.

### Si la BD se quedó a medias

Si un script de `docker-entrypoint-initdb.d` falla, la imagen de PostgreSQL **no** vuelve a inicializar al reiniciarse (el volumen ya existe) y el contenedor aparece `healthy` con un esquema incompleto. Corrige el SQL y empieza de cero con `docker compose down -v` (⚠ borra los datos locales) y `docker compose up -d --build`.
