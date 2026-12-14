# Auditoría de `develop` tras integrar frontend y backend (2026-12-13)

> **Para los agentes:** léela antes de tocar Docker, el esquema, `server.ts`, `api/mode.ts` o la conexión con Moodle. Resume qué falló al juntar el Módulo 2 del frontend (Claude) y del backend (Antigravity), qué se corrigió y qué queda pendiente. Las correcciones están en el PR de la rama `claude/project-thread-6h1fz7` hacia `develop`.

**Quién:** Claude (sesión del chat del proyecto), con autorización expresa de Leo para revisar y corregir **frontend y backend** en esta auditoría (excepción puntual a `AGENT_RULES.md` § 2, registrada aquí).
**Base auditada:** `develop` en `f13ceb9` (merge del PR #21).
**Qué se hizo:** levantar todo con Docker desde un volumen vacío, correr las suites, ~85 pruebas de caja negra contra la API real, un recorrido de usuario con Playwright, pruebas de persistencia y de migración desde una BD antigua, aislamiento por cuenta y comparación del contrato con lo que envían y esperan ambos lados.

## 1. Resumen

| | Resultado |
|---|---|
| `docker compose up -d --build` en una máquina limpia | **Fallaba** (A-01). Corregido: los tres servicios quedan `healthy` |
| Pruebas del backend | 233/233 (241/241 el 2026-12-14) con PostgreSQL (`TEST_DATABASE_URL`). Antes: las 21 de PostgreSQL **fallaban** por A-01; sin `TEST_DATABASE_URL` se saltaban y el fallo no se veía |
| Pruebas del frontend | 450/450 (antes 443; +7 de regresión; 457/457 el 2026-12-14). `tsc`, `oxlint` y `vite build` limpios |
| Caja negra de la API (`auditoria/api-blackbox.sh`) | 82/83 correctas; tras los cambios del 2026-12-14, 84/85. La que no: `?completed=foo` (O-02) |
| Recorrido de usuario (`auditoria/ui-flow.cjs`) | 8/8 tras las correcciones |
| Persistencia | Los datos siguen tras `restart`, `down` + `up` y reconstruir imágenes |
| Migración desde una BD anterior a las cuentas | Correcta (tras A-01): 001–004 se aplican y no se pierde ninguna fila |
| Aislamiento por `user_id` | Correcto: otra cuenta recibe `404` en GET/PUT/PATCH/DELETE de recursos ajenos y `400` al usar una materia ajena |
| URL de Moodle | Se guarda cifrada (no aparece en claro en la BD) y nunca sale en respuestas ni logs |

## 2. Hallazgos corregidos

Severidad: **Crítica** (impide usar la app), **Alta** (pierde datos o rompe el flujo principal), **Media** (funciona mal en un caso real), **Baja** (molestia o diagnóstico).

### A-01 · Crítica · `schema.sql` y la migración 003 fallaban en una BD vacía
- **Síntoma:** `docker compose up` en una máquina nueva: `ERROR: check constraint "settings_auto_delete_days_check" already exists`. La BD quedaba solo con `users`, el contenedor `db` se reiniciaba y aparecía `healthy` con un esquema a medias, y `backend` y `frontend` no arrancaban. Ya estaba avisado en la `BITACORA` (BLOQUEO del 2026-12-12) y llegó a `develop` sin corregir.
- **Causa:** PostgreSQL nombra la CHECK de la **columna** `auto_delete_days` como `settings_auto_delete_days_check`, y la restricción de **tabla** usaba ese mismo nombre. La migración 003 tenía el mismo choque, así que una BD anterior a las cuentas tampoco podía actualizarse. Las pruebas de PostgreSQL lo habrían detectado, pero se saltan si no hay `TEST_DATABASE_URL`.
- **Corrección:** la restricción de tabla pasa a llamarse `settings_auto_delete_requires_days` en `schema.sql` y en `003_accounts_user_id.sql`. Editar una migración ya publicada suele estar prohibido; aquí es seguro porque **nunca pudo crear la tabla con éxito**.
- **Regresión:** `pg.repositories.test.ts` aplica `schema.sql` y ahora comprueba que la restricción de tabla sigue rechazando `autoDelete` sin días.
- **Lección:** una prueba que se salta no protege. Conviene que la CI (hito 9) levante PostgreSQL y defina `TEST_DATABASE_URL`.

### A-04 · Media · El backend no se apagaba con `docker compose stop`
- **Síntoma:** `stop`/`restart` del backend tardaba 10 s y terminaba con código 137 (matado).
- **Causa:** solo se escuchaba `SIGINT` (Ctrl+C). Docker envía `SIGTERM`, y Node como PID 1 lo ignora si nadie lo escucha; las conexiones a PostgreSQL se cortaban de golpe.
- **Corrección:** `server.ts` usa la misma función de apagado para `SIGINT` y `SIGTERM`. Ahora se detiene en menos de 1 s.

### A-05 · Baja · El calendario de ejemplo daba 500 dentro de Docker
- **Síntoma:** `GET /api/dev/moodle-sample.ics` → 500 (`ENOENT /app/fixtures/moodle-sample.ics`), así que no se podía probar Moodle sin un Moodle real.
- **Causa:** `backend/Dockerfile` no copiaba `fixtures/`. El compose arranca con `NODE_ENV=development`, que activa la ruta.
- **Corrección:** la imagen copia `fixtures/moodle-sample.ics` (la ruta sigue desactivada en producción).

### A-06 · Alta · El frontend seguía usando datos simulados para ajustes y Moodle
- **Síntoma:** con la configuración por defecto (Docker o `npm run dev`), lo que se cambiaba en Configuración se guardaba **en la memoria del navegador** (se perdía al recargar) y la URL de Moodle «guardada» no existía para el backend: la página Moodle seguía diciendo «no configurado».
- **Causa:** `VITE_USE_MOCKS` estaba activo por defecto (`api/mode.ts`, `frontend/Dockerfile`, `docker-compose.yml`) a la espera de que existiera el backend. El backend los implementó en su Módulo 2 y nadie cambió el interruptor (estaba anotado como pendiente en `DOCKER.md`).
- **Verificación previa:** con el backend real, Playwright recorrió ajustes, guardar URL, probar conexión, sincronizar y desconectar: las respuestas coinciden con lo que usa el frontend (`Settings` igual campo a campo; `GET /moodle/status` devuelve `MoodleConnection` más `mode` y `problem`, un superconjunto compatible).
- **Corrección:** el valor por defecto pasa a ser el backend real; los mocks solo con `VITE_USE_MOCKS=true`. Prueba de regresión en `api/mode.test.ts`.

### A-07 · Baja · Configuración › Sincronización mostraba un estado viejo
- **Síntoma:** después de «Sincronizar ahora» seguía diciendo «Conectado» sin el número de eventos, o sin el último error si la sincronización fallaba.
- **Causa:** `useMoodleConnection` solo pedía `/moodle/status` al abrir la app.
- **Corrección:** el hook expone `refresh()` y la página Moodle lo llama tras cada intento (bien o mal). Pruebas en `useMoodleConnection.test.tsx` y `MoodleSyncPage.test.tsx`.

### A-08 · Media · Sin `MOODLE_ENCRYPTION_KEY`, conectar Moodle fallaba sin pista
- **Síntoma:** con `docker compose up` tal cual, «Guardar y probar» respondía 503 «Falta configurar MOODLE_ENCRYPTION_KEY» y el log del servidor no decía nada al arrancar.
- **Corrección:** `.env.example` en la raíz (lo lee docker compose) con cómo generar la clave, y un aviso al arrancar el backend si falta o no es válida. No se hizo obligatoria: tareas y materias funcionan sin ella.

### A-09 · Baja · Fechas límite de otro año sin el año
- **Síntoma:** una entrega del 29 feb 2028 se mostraba «29 feb», como si fuera de este año.
- **Corrección:** `formatDueDate` añade el año cuando no es el actual. Pruebas en `date.test.ts`.

### Falsos positivos descartados (A-02, A-03)
Dos «fallos» de la primera pasada de caja negra eran errores **de la prueba**: se usó como «id inexistente» `11111111-1111-4111-8111-111111111111`, que es el id de una materia del `seed.sql`. La API respondió bien (200 al leerla, 201 al crear una tarea en ella, 204 al fusionar en ella). El script usa ahora `99999999-…`. Se dejan anotados porque enseñan algo: antes de culpar al código, revisa los datos de la prueba.

## 2 bis. Cambios decididos por Leo tras la auditoría (2026-12-14, mismo PR)

| Decisión | Qué se hizo | Pruebas |
|---|---|---|
| **CP-002 aprobado** | `API_CONTRACT.md`: `Settings`, `MoodleConnection`, `GET /moodle/status`, `PUT/DELETE /moodle/connection` y `POST /moodle/connection/test` pasan a `IMPLEMENTADO`. La URL de Moodle **solo se almacena**: se **retiró** `GET /api/moodle/connection` (no devolvía la URL, pero duplicaba `/status` y estaba fuera del contrato). El frontend no lo usaba | `module2.blackbox.test.ts`: ese `GET` responde `404`; el resto de casos usan `GET /moodle/status` |
| **CP-005 aprobado: título ≤ 250** | Backend: `400` con `field: "title"` al crear o editar con más de 250 (tras recortar espacios). Moodle: títulos más largos se recortan con «…» al importar, para que se puedan editar. Frontend: contador «N/250» desde 200, campo en rojo y envío bloqueado; sin `maxLength`, que recortaría lo pegado en silencio | `task.service.test.ts`, `moodle.service.test.ts`, `TaskForm.test.tsx`, `taskRules.test.ts`; caja negra: 250 → 201, 251 → 400 |
| CP-003 y CP-004 | Siguen **pendientes** (no se implementan). CP-004 lleva ahora una explicación en palabras simples | — |
| Pantalla «Sin conexión» (O-05) | Se diseña antes en Figma | — |

## 3. Observaciones pendientes (no corregidas)

No se corrigieron porque cambian el contrato, necesitan una decisión de Leo o son de un hito futuro. Las que tocan el contrato están en [`CHANGE_PROPOSALS.md`](../colaboracion/CHANGE_PROPOSALS.md).

| Id | Severidad | Qué | Por qué no se corrigió | Dónde |
|---|---|---|---|---|
| O-01 | Media (futura) | **SSRF:** `PUT /moodle/connection` y `POST /moodle/connection/test` aceptan cualquier `https://` y el servidor la descarga, incluso IP privadas (`https://10.x`, `https://127.0.0.1:5432`) o nombres internos (`https://db`). `POST /moodle/connection/test` con `{ url }` responde mensajes distintos según el fallo (no conecta, código HTTP, no es un calendario), lo que permite explorar la red interna. Hoy hay una sola cuenta local; importa al abrir cuentas (hito 10) y al desplegar en AWS (hito 13) | Es una regla de seguridad nueva del backend | CP-004 |
| O-02 | Baja | `GET /tasks?completed=foo` (o `TRUE`) se trata como `false` en lugar de `400` | El contrato no dice qué hacer; cambiarlo es cambiar el contrato | CP-003 |
| ~~O-03~~ | Baja | ~~`GET /api/moodle/connection` existe en el backend y no en el contrato; las etiquetas `NUEVO` de ajustes y conexión siguen sin pasar a `IMPLEMENTADO`~~ | **Resuelta el 2026-12-14** (Leo aprobó CP-002): contrato actualizado y endpoint retirado | CP-002 |
| O-04 | Baja | El formulario de la URL de Moodle exige `https`, así que el calendario de ejemplo local (`http://localhost:3000/...`) solo se puede conectar por la API. Es correcto para producción | Decisión de producto; el script `ui-flow.cjs` lo hace por la API | — |
| O-05 | Baja | Con el backend caído, la app muestra «Error del servidor (502)» y métricas en 0 («ninguna, bien»), no el estado «Sin conexión» de la pantalla 51 | Leo (2026-12-14): **primero se diseña en Figma**, junto con las demás pantallas que falten por definir; después se programa | Contrato § 6.5 |
| ~~O-06~~ | Baja | ~~No hay límite de longitud en el título (se aceptó un título de 10 000 caracteres)~~ | **Resuelta el 2026-12-14**: máximo 250 (ver § 2 bis). Descripción y nombre de materia siguen sin límite | CP-005 |
| O-07 | Info | `restart: unless-stopped` en `db` + scripts de `docker-entrypoint-initdb.d` que fallan = el contenedor se reinicia **sin** volver a inicializar y queda `healthy` con un esquema incompleto. Si vuelve a pasar: `docker compose down -v` y arrancar de nuevo, **después** de corregir el SQL | Comportamiento de la imagen de PostgreSQL | `DOCKER.md` |

## 4. Cómo reproducir

```bash
git checkout develop                      # o la rama del PR para ver lo corregido
cp .env.example .env                       # y pon una MOODLE_ENCRYPTION_KEY generada
docker compose down -v                     # ⚠ borra los datos locales: solo si quieres empezar de cero
docker compose up -d --build               # db → backend → frontend, todos «healthy»
docker compose logs db | grep ERROR        # en develop sin corregir: el error de A-01

# Pruebas
cd backend && TEST_DATABASE_URL=postgres://studyflow:studyflow_dev_password@localhost:5433/studyflow_dev npm test
cd frontend && npm test && npm run build

# Caja negra (crea datos de prueba)
bash docs/tecnica/auditoria/api-blackbox.sh

# Recorrido de usuario con Playwright (crea datos de prueba)
NODE_PATH=$(npm root -g) node docs/tecnica/auditoria/ui-flow.cjs

# Persistencia
docker compose restart && curl -s localhost:8080/api/tasks | head -c 200
docker compose down && docker compose up -d   # sin -v: los datos siguen

# Apagado ordenado (A-04): debe tardar < 1 s
time docker compose stop backend
```

Para la migración desde una BD antigua se inicializó un PostgreSQL aparte con `schema.sql` y `seed.sql` del commit `2f1db64` (antes de las cuentas), se añadió una tarea y se arrancó el backend nuevo contra él: aplica 001–004 y la tarea sigue, asignada a la cuenta por defecto.

**Nota del entorno de la auditoría:** el contenedor de la auditoría sale a internet por un proxy con certificado propio, así que las imágenes se construyeron con un archivo de compose adicional (fuera del repositorio) que añade ese certificado. No afecta a nadie más: en un equipo normal basta con los comandos de arriba.

## 5. Qué conviene entender (para Leo)

1. **Integrar es una prueba en sí misma.** Cada lado pasaba sus pruebas por separado; los fallos aparecieron al juntarlos y arrancar desde cero (A-01, A-06). Por eso la CI debería levantar PostgreSQL y ejecutar todo junto.
2. **Una prueba omitida no es una prueba que pasa.** «37 skipped» escondía un esquema roto.
3. **Los interruptores temporales (mocks) necesitan dueño y fecha de retirada.** Si no, se quedan encendidos cuando ya no hacen falta.
4. **Revisa que la IA arregló lo que avisó.** El BLOQUEO de A-01 estaba en la bitácora y aun así se fusionó.
