# Auditoría histórica de `develop` tras integrar frontend y backend (2026-12-13)

> **Para los agentes:** léela antes de tocar Docker, el esquema, `server.ts`, `api/mode.ts` o la conexión con Moodle. Resume qué falló al juntar el Módulo 2 del frontend (Claude) y del backend (Antigravity), qué se corrigió y qué queda pendiente. Las correcciones están en el PR de la rama `claude/project-thread-6h1fz7` hacia `develop`.

**Quién:** Claude (sesión del chat del proyecto), con autorización expresa de Leo para revisar y corregir **frontend y backend** en esta auditoría (excepción puntual a `AGENT_RULES.md` § 2, registrada aquí).
**Base de esta primera auditoría:** `develop` en `f13ceb9` (merge del PR #21). Las verificaciones posteriores y el estado vigente se registran en las secciones añadidas con su fecha; la sección 6 contiene esta revisión correctiva.
**Qué se hizo:** levantar todo con Docker desde un volumen vacío, correr las suites, ~85 pruebas de caja negra contra la API real, un recorrido de usuario con Playwright, pruebas de persistencia y de migración desde una BD antigua, aislamiento por cuenta y comparación del contrato con lo que envían y esperan ambos lados.

## 1. Resumen

### Verificación de integración actual (2026-12-14)

Se repitieron las verificaciones disponibles en el checkout actual para contrastar el estado con el código:

| Comprobación | Resultado |
|---|---|
| Backend `npm test` | **562 pasan; 166 se omiten** (728 en total). Los omitidos requieren `TEST_DATABASE_URL` y PostgreSQL |
| Backend `npm run build` | Correcto (`tsc`) |
| Frontend `npm test` | **609/609 pasan** |
| Frontend `npm run lint` | Correcto |
| Frontend `npm run build` | Correcto (`tsc -b` y Vite) |
| API en vivo / stack Docker | **No verificado en esta ejecución**: Docker Desktop denegó el acceso a su API y el entorno no permitió alcanzar los puertos locales. No se alteró el stack ni su base de datos |

La cobertura unitaria, de componentes y HTTP en memoria está en verde. La integración con PostgreSQL y el recorrido del navegador quedan pendientes de ejecutar en un entorno con Docker/PostgreSQL accesible. Los README del frontend y de datos demo y la tabla de pruebas de `ARQUITECTURA.md` se alinearon con este estado. También se corrigió el estado de Revisión › Materias, cuyo backend ya implementa `subject` y `/moodle/courses`.

| | Resultado |
|---|---|
| `docker compose up -d --build` en una máquina limpia | **Fallaba** (A-01). Corregido: los tres servicios quedan `healthy` |
| Pruebas del backend | 233/233 (241/241 el 2026-12-14) con PostgreSQL (`TEST_DATABASE_URL`). Antes: las 21 de PostgreSQL **fallaban** por A-01; sin `TEST_DATABASE_URL` se saltaban y el fallo no se veía |
| Pruebas del frontend | 450/450 (antes 443; +7 de regresión; 457/457 el 2026-12-14). `tsc`, `oxlint` y `vite build` limpios |
| Caja negra de la API (`auditoria/api-blackbox.sh`) | 82/83 correctas; tras los cambios del 2026-12-14, 84/85 y, en la segunda ronda, **99/99** (O-02 resuelta) |
| Recorrido de usuario (`auditoria/ui-flow.cjs`) | 8/8 tras las correcciones; 14/14 en la segunda ronda (con «Sin conexión») |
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
| CP-003 y CP-004 | Pendientes ese día; implementados en la segunda ronda (§ 2 ter) | — |
| Pantalla «Sin conexión» (O-05) | Se diseña antes en Figma; diseñada e implementada en la segunda ronda (§ 2 ter) | — |

## 2 ter. Segunda ronda del 2026-12-14: pantallas, CP-003, CP-004 y «Sin conexión»

Orden pedido por Leo: 1) repasar las pantallas de Figma frente al código y corregir o crear las que falten, 2) CP-003 y CP-004 con protección de rutas, 3) programar las pantallas, 4) auditar con pruebas, Docker y navegador.

### Figma frente al código

Archivo «StudyFlow — Design System y pantallas», página Pantallas (54 pantallas tras esta ronda). El código sigue la primera versión de la interfaz (barra lateral con Filtrar, Prioridad y mini calendario); Figma ya refleja el rediseño v0.4. Por eso la mayoría de diferencias no son errores sino trabajo pendiente de otros hitos.

| Grupo | Pantallas | Estado en el código |
|---|---|---|
| Tareas (tablero, lista, calendario, nueva, edición, solo título, sin materia ni fecha, oscuro) | 02, 03, 04, 08, 10, 13, 33, 34, 44 | Funcionan; el aspecto es el de la primera versión (cabecera, barra lateral y filtros distintos de Figma) |
| Estados de la lista | 48 vacía, 49 sin resultados, 50 cargando | Existen con otro aspecto; «cargando» es un spinner, no esqueletos |
| Configuración y Moodle | 07, 14, 15, 16, 20, 28, 27, 36, 37 | Funcionan con la API real (CP-002); aspecto de la primera versión |
| **Sin conexión** | **51** | **Corregida en Figma e implementada** (abajo) |
| **Título demasiado largo** | **54 (nueva)** | **Creada en Figma**; el código ya lo hacía (CP-005) |
| Revisión, «Mis cambios», recordatorios | 22–26, 35, 38–40, 47 | No existen: dependen de Revisión v0.4 en el backend |
| Cuentas y perfil | 17, 18, 29–32 | No existen: hito 10 (autenticación) |
| Notificaciones, ayuda, tooltip | 19, 21, 41 | No existen |
| Documentos e IA | 05, 06 | No existen: hitos 11 y 12 |
| Inicio y móvil | 01, 09, 45, 46, 52, 53 | No hay pantalla Inicio; en móvil la app es la de escritorio adaptada, sin cajón ni hoja inferior |

**Correcciones en Figma:**
- **51 · Sin conexión** tenía cuatro incoherencias con su propio mensaje («lo que crees o edites no se guardará»): el pie de la barra lateral decía «API conectada · PostgreSQL» en verde, las tarjetas mostraban los botones Editar y Borrar, una tarjeta estaba en estado *Hover* y «Añadir tarea» seguía activo. Ahora: indicador en rojo «Sin conexión con el servidor» (variante `Status=Error`), tarjetas sin acciones y en estado normal, casillas atenuadas, «Añadir tarea» desactivado y el texto del aviso alineado con lo programado: «Mostramos tus tareas de las 18:40. Hasta que vuelva la conexión no se pueden crear ni editar.»
- **54 · Nueva tarea — título demasiado largo** (nueva, copia de la 33): campo Título en estado *Error* con un título de 267 caracteres y la ayuda «El título no puede tener más de 250 caracteres. · 267/250».

**Evaluación (crítica y accesibilidad):** el aviso usa `role="alert"`, explica qué pasa, qué se sigue viendo y qué hacer, y no depende solo del color (texto «Sin conexión…» además del punto rojo). Los colores del aviso son tokens ya cubiertos por `styles/contrast.test.ts`. Los controles desactivados quedan atenuados; WCAG no exige contraste a lo desactivado, pero el motivo se dice en el aviso. Pendiente: una versión móvil de la 51 y que las pantallas 48–50 sigan el diseño nuevo.

### CP-003 · `400` ante parámetros raros (backend)

- `middlewares/queryGuard.ts` → `allowQuery(...)`: cada ruta declara los parámetros de consulta que admite; un parámetro desconocido (`?compelted=true`), repetido (`?completed=true&completed=false`) o con forma de objeto (`?priority[$ne]=low`) da `400`. Las rutas sin parámetros rechazan cualquiera.
- `GET /tasks`: `completed` solo `true`/`false` (antes `foo` o `TRUE` se leían como `false`); `subjectId` un id (letras, números, `-`, `_`, hasta 64) o `none`.
- `DELETE /subjects/:id`: `into` sin `tasks=merge` → `400`; `tasks=merge` sin `into` válido → `400`.
- Los ids de ruta (`/:id`) se mantienen: un id que no existe sigue siendo `404`, como dice el contrato.
- Pruebas: `queryValidation.test.ts` (16).

### CP-004 · La URL de Moodle no puede apuntar a destinos internos (backend)

Tres capas en `services/ics.downloader.ts`:
1. **Forma** (`assertAllowedUrl`): solo `https` y puerto 443, sin usuario ni contraseña, sin IP escritas a mano (también en decimal o hexadecimal, que `new URL` normaliza) y sin nombres internos (`db`, `backend`, `localhost`, `*.internal`, `*.local`…).
2. **IP real al conectar**: `fetch` usa un `Agent` de `undici` con una resolución DNS vigilada. Si **alguna** IP del nombre es privada, loopback, link-local (metadatos de AWS), NAT de operador, multicast o reservada, en IPv4 o IPv6, la conexión no se abre (`FeedError('blocked')`). Se comprueba al conectar y no antes para que un DNS que cambia de respuesta (DNS rebinding) no se cuele. Las redirecciones siguen limitadas al mismo origen y cada salto pasa por la misma comprobación.
3. **Forma de Moodle** al guardar o probar una URL nueva (`isMoodleCalendarUrl`): `…/calendar/export_execute.php` con `userid` numérico y `authtoken`.

Además, `moodle.service.ts` responde **un único mensaje** a cualquier fallo al verificar una URL nueva, para que el campo no sirva de sonda. Los motivos detallados se conservan para la URL ya guardada.

**Protección de rutas:** `middlewares/rateLimit.ts` limita a 10 descargas por cuenta y minuto el conjunto de guardar, probar y sincronizar (`429` con `Retry-After`). Vive en memoria: con varias instancias (AWS) habrá que moverlo a la BD o a Redis. Leer el estado (`GET /moodle/status`) no cuenta.

Dependencia nueva: `undici` (el mismo cliente HTTP que ya trae Node 22 para `fetch`, instalado como paquete para poder pasarle el `Agent`).

Pruebas: `ics.downloader.test.ts` (+56: destinos rechazados, tabla de IP, forma de Moodle, DNS falso que apunta a la red interna), `module2.blackbox.test.ts` (+26: ninguna URL interna provoca una petición; mismo mensaje para todos los fallos) y `rateLimit.test.ts` (4). Comprobado también con la imagen real: `docker run --add-host aulavirtual.ejemplo.edu:<IP de db>` → `blocked`, y lo mismo con `169.254.169.254`.

### Pantalla 51 en el frontend

- `hooks/useServerStatus.ts`: consulta `GET /api/health` al abrir, cada 30 s, al recuperar la red y al volver a la pestaña, con un límite de 5 s (`api/health.ts`). Al reconectar recarga tareas, materias y Moodle.
- `components/OfflineBanner.tsx`: «No hay conexión con el servidor», la hora de los datos que se ven y «Reintentar». Sustituye al «Error del servidor (502)…» técnico.
- Sin conexión: «Nueva tarea» y «Añadir tarea» desactivados, las vistas de tareas dentro de un `<fieldset disabled>` (desactiva casillas y botones también para el teclado) y arrastrar en el tablero bloqueado.
- La barra lateral ya no dice «API conectada» siempre: «Comprobando conexión…», «API conectada» o «Sin conexión con el servidor».
- Pruebas: `useServerStatus.test.tsx` (5), `OfflineBanner.test.tsx` (3), `health.test.ts` (4) y el paso 7 de `ui-flow.cjs` (apaga y enciende el backend de verdad).

### Hallazgo nuevo de esta ronda

**A-10 · Media · Con el backend parado, la app se quedaba «Sincronizando con la API...» hasta un minuto.** Al probar la pantalla 51 en Docker, `docker compose stop backend` no daba `502` enseguida: nginx guarda la IP del backend en su caché DNS (`valid=10s`) y conectar a una IP que ya no existe espera el `proxy_connect_timeout` por defecto, 60 s. **Corrección:** `proxy_connect_timeout 5s` en `frontend/nginx.conf` y límite de 5 s en la comprobación de salud del frontend. **Prueba:** `health.test.ts` y el paso 7 de `ui-flow.cjs`.

### Verificación de la segunda ronda

| | Resultado |
|---|---|
| Backend con PostgreSQL | 343/343 (`tsc` limpio) |
| Frontend | 469/469; `tsc`, `oxlint` y `vite build` limpios |
| Docker desde cero (volumen desechable del proyecto de verificación) | Los tres servicios `healthy` |
| Caja negra (`api-blackbox.sh`) | 99/99, incluido `?completed=foo` → `400` (antes O-02) |
| Recorrido de usuario (`ui-flow.cjs`) | 14/14, con la pantalla «Sin conexión» apagando y encendiendo el backend |

**Límites de esta verificación (para no dar por probado lo que no se probó):**
- El recorrido en navegador se hizo con Playwright dentro del entorno de la auditoría. La extensión de Chrome de Leo corre en su PC y no alcanza `localhost` de este entorno; para repetirlo ahí, Leo tiene que levantar `docker compose up -d --build` en su equipo.
- Tras A-10, Docker Hub limitó las descargas (`429 Too Many Requests`) y la imagen del frontend no se pudo reconstruir. El `nginx.conf` y el `dist/` nuevos se copiaron al contenedor en marcha (`docker cp` + `nginx -s reload`) para la prueba. El Dockerfile no cambió y ya se había construido desde cero en esta misma ronda; aun así, conviene que Leo haga un `docker compose up -d --build` al revisar.
- En este entorno no hay DNS externo: un dominio público que apunta a `127.0.0.1` (`localtest.me`) falla como `network` y no como `blocked`. El resultado para la persona es el mismo (`400` con el mensaje único); la comprobación de IP se verificó con `--add-host`.

## 2 quater. Sesión Backend del 2026-12-14: cierre del hito 1 y Revisión v0.4 (hito 4, primera parte)

> **Quién:** Claude, sesión Backend (`feature/backend`). Solo se tocó `backend/` y documentación. Aquí se anota lo que **ya funciona**, lo que **falta** y las **decisiones** que Leo debe revisar. Para el frontend, el resumen operativo está en la [`BITACORA`](../colaboracion/BITACORA.md) y en `API_CONTRACT.md` § 3.6.

### Qué se hizo

| Hito | Estado | Detalle |
|---|---|---|
| **1 · Tareas v0.4** (backend) | **Cerrado** | Prueba de integración «crear con solo el título» (`app.test.ts`): 201, «Sin materia», prioridad Media, sin fecha ni hora, se puede volver a leer. Más: título de solo espacios → 400 y no crea nada |
| **4 · Revisión v0.4** | **Parcial (≈ 80 %)** | Funcionan los tipos `missing`, `duplicate`, `changed` y `returned`, con borrado automático. **Falta** el tipo `subject` y las reglas de curso (ver «Lo que falta») |

**Revisión v0.4, por capas:**
- **BD:** migración `005_review_v04.sql` (y `schema.sql`): `tasks.linked_to_moodle`, `moodle_updated_at`, `external_url`, `moodle_snapshot` y la tabla `review_items`. Idempotente; el relleno de `linked_to_moodle` solo ocurre la primera vez, para no volver a vincular lo que el estudiante «Conservó».
- **Reglas puras** (`services/review.rules.ts`): `normalizeTitle`, `fingerprint` (huella exacta), `similarity` (trigramas, 0–100) y `diffMoodleFields`.
- **Repositorios:** `review.repository.ts` (memoria) y `pg.review.repository.ts`; `ITaskRepository` gana `findMoodleSnapshots` y `setMoodleSnapshot`.
- **Servicios:** `review.service.ts` (listar, resolver, contar, borrado automático) y la sincronización reescrita en `moodle.service.ts`.
- **HTTP:** `GET /api/review`, `POST /api/review/:id/resolve`, contadores reales en `GET /api/moodle/status`.

### Decisiones tomadas (Leo: revisa y di si alguna no te convence)

| # | Decisión | Por qué | Alternativa descartada |
|---|---|---|---|
| 1 | La similitud se calcula **en TypeScript con trigramas**, no con `pg_trgm` | La memoria (pruebas) y PostgreSQL dan el mismo resultado y no hace falta instalar una extensión | `pg_trgm`: más rápido con muchas filas, pero dos implementaciones que pueden divergir |
| 2 | **Guarda de números:** si los números del título no coinciden, similitud = 0 | «Tarea 1» y «Tarea 2» comparten casi todos los trigramas y llenarían la Revisión de falsos duplicados | Solo el umbral del 80 % |
| 3 | La descripción solo cuenta si **las dos** tareas la tienen | Una tarea manual casi nunca lleva descripción y no debe bajar la nota contra una de Moodle | Comparar siempre título + descripción |
| 4 | Dos tareas **de Moodle con distinta fecha no se comparan** | Un cuestionario semanal repite título y es otra entrega | Compararlas igual |
| 5 | Moodle **no pisa** lo que editaste o completaste: genera `changed` con `before` = tu versión y `after` = la de Moodle | Es lo que pide REQUISITOS («una completada sigue completada», «avisar») sin perder tu trabajo. Para saber si la tocaste se guarda una **copia de lo último que envió Moodle** (`moodle_snapshot`) | Pisar siempre y guardar tu versión aparte: eso es «Mis cambios» (hito 5) y no cubre las completadas |
| 6 | Las que «ya no están» **se ocultan de `GET /tasks`** mientras tengan un aviso abierto, sin reutilizar `archivedAt` | `archivedAt` pertenece al archivo v0.2 que el frontend aún usa; mezclarlos habría dejado avisos inconsistentes (confirmar desde el archivo dejaba el aviso abierto) | Marcar con `archivedAt` |
| 7 | **Una tarea importada antes de la v0.4 no tiene copia.** ~~La primera sincronización asume que no la tocaste~~ → **Corregido (§ 2 sexies):** si se modificó alguna vez (`updatedAt` > `createdAt`) se trata como tocada y avisa; si nunca se modificó, se actualiza | No hay forma de saber qué editaste antes. Se prefiere un aviso de más a perder una edición | Avisar siempre la primera vez |
| 8 | **Resolver reclama primero y ejecuta después** | Descartar borra la tarea y, en PostgreSQL, su aviso cae en cascada; si se ejecutaba antes, el aviso desaparecía y la respuesta era 409. Además, dos peticiones simultáneas: solo una gana | Transacción SQL (más código en los dos repositorios) |
| 9 | El borrado automático corre **al sincronizar y también al leer** `GET /review` y `GET /moodle/status` | Depende del tiempo, no de quién pregunte; es idempotente y evita depender de un proceso en segundo plano (aún no existe) | Solo al sincronizar: un aviso vencido seguiría visible hasta la siguiente sincronización |
| 10 | `SyncSummary.review` = avisos **nuevos de esa sincronización**; `archived`/`restored` quedan en `0` | El contrato no precisaba qué contaba `review`; los abiertos totales ya están en `reviewCounts`. El frontend actual lee `archived`/`restored` | Contar los abiertos; quitar los campos viejos (rompe el frontend) |

### Pruebas ejecutadas (reales, con PostgreSQL local de Leo en un esquema temporal que se borra al terminar)

| | Resultado |
|---|---|
| Backend completo (`TEST_DATABASE_URL`) | **392/392** (antes 345/345 tras el hito 1); `tsc --noEmit` limpio |
| `moodle.sync-rules.test.ts` | 56 (28 en memoria + 28 en PostgreSQL), reescrito para v0.4: huella exacta, parecida ≥ 80 %, guarda de números, `changed` con edición y con completada, aceptar / volver a mi versión sin avisos repetidos, «ya no está», reaparece, conservar → volvió → vincular / mantener separada, descartar con lápida, borrado automático (con el borde exacto de N días), calendario vacío y descarga fallida |
| `review.rules.test.ts` | 16 casos de las funciones puras |
| `pg.repositories.test.ts` | +6: copia de Moodle, el `CHECK` que impide una manual vinculada, aislamiento por cuenta del repositorio de Revisión, ids que no son UUID, cascada al borrar la tarea y la migración 005 (idempotente y sin re-vincular) |

**No se ejecutó** (no lo digo como hecho): `docker compose up --build` con la imagen nueva (la base y los contenedores de Leo estaban en uso y no se tocaron), `api-blackbox.sh` y `ui-flow.cjs`. La migración 005 se probó sobre bases temporales (una vacía con `schema.sql` y una «antigua» creada a mano), no sobre los datos reales de Leo: **se aplicará sola la próxima vez que arranque el backend** (`runMigrations`). Conviene que Leo haga un `docker compose up -d --build` al revisar.

### Lo que falta del hito 4

1. **Tipo `subject` + «Materias» (pantalla 25):** crear el aviso cuando llega una materia nueva de Moodle o parecida a una existente; acciones `rename`, `merge`, `keepSeparate`. Necesita `Subject.moodleCourseCode` y una tabla de cursos por cuenta.
2. **`GET/PUT /api/moodle/courses[/:code]`** (D-07, aprobado): sustituye a `MOODLE_COURSE_NAMES` del `.env` y da la segunda pregunta de la ventana 27. Hoy los nombres siguen saliendo del `.env`.
3. **Transición del archivo v0.2** (contrato § 5.2): convertir las ya archivadas en `missing` y retirar `GET /tasks/archived` y `POST /tasks/:id/confirm`. Va por `CHANGE_PROPOSALS.md` y hay que coordinarla con el frontend.
4. **Hora de Moodle:** las importadas siguen venciendo a fin de día. Importar la hora exige convertir a la zona horaria del estudiante (`Settings.timezone`); es un cambio con riesgo y no estaba pedido.

### Observaciones nuevas (no corregidas)

| Id | Severidad | Qué | Por qué no se corrigió |
|---|---|---|---|
| ~~O-10~~ | Baja | **Resuelta para una instancia (§ 2 quinquies).** Dos sincronizaciones **simultáneas** de la misma cuenta no se bloquean entre sí: podrían crear dos avisos iguales o dos tareas. El `UNIQUE (user_id, external_uid)` impide duplicar tareas (la segunda falla con 500), pero no los avisos | El contrato lo deja `PENDIENTE` (409 a la segunda, o ignorarla). Hoy el límite de 10 descargas por minuto lo hace improbable |
| O-11 | Baja | `GET /moodle/status` y `GET /review` **pueden borrar** (borrado automático vencido). Es intencional (decisión 9) pero un `GET` con efectos sorprende | Alternativa: un proceso en segundo plano, que llega con el despliegue (hito 13) |
| O-12 | Baja | `duplicatesDiscarded` cuenta **cada** sincronización (el evento descartado no deja lápida, así que se vuelve a descartar). No duplica nada, solo infla el número | Evita guardar un UID descartado: si borras la tarea que lo causó, el evento sí entra |
| O-13 | Info | Cada sincronización carga **todas** las tareas de la cuenta para buscar duplicados. Sin problema para uso personal; con miles de tareas por cuenta habría que indexar | Optimización prematura |
| O-14 | Info | La sincronización no está en una **transacción**: si falla a la mitad (p. ej. se cae la BD) quedan cambios parciales. Al repetirla es idempotente y se completa | Cambiaría la firma de todos los repositorios |

## 2 quinquies. Segunda entrega del hito 4 (2026-12-14): materias de Moodle, reglas por curso y pruebas

> **Quién:** Claude, sesión Backend (`feature/backend`). Continúa la § 2 quater. Solo se tocó `backend/` y documentación. Hay un commit por cada trozo de trabajo (`git log feature/backend`).

### Qué se hizo

| Trozo | Estado | Detalle |
|---|---|---|
| **Aviso «Materias» (pantalla 25)** | **Hecho** | Tipo `subject` con `courseCode`, `similarSubjectId` + `similarity`, `importedTaskCount`; acciones `rename`, `merge`, `keepSeparate` |
| **`GET/PUT /api/moodle/courses`** (D-07) | **Hecho** | Reglas `assign` / `recreate` por código de curso, por cuenta. `MOODLE_COURSE_NAMES` del `.env` sigue funcionando como respaldo |
| **`Subject.moodleCourseCode`** | **Hecho** | Migración `006_moodle_courses.sql`. Solo lectura por HTTP |
| **Candado de sincronización (O-10)** | **Hecho** (una instancia) | La segunda sincronización simultánea responde `409` |
| **Cabeceras y 413** | **Hecho** | Tres hallazgos de la prueba de seguridad, corregidos (abajo) |
| Transición del archivo v0.2 | **Propuesta CP-006**, esperando a Leo | No se hace sin decidirlo: rompería el frontend actual |
| Hora de Moodle | **Propuesta CP-007**, esperando a Leo | Cambia `dueDate` de tareas ya importadas |

**Cómo decide la sincronización la materia de un evento** (orden): regla `assign` del curso → materia ya ligada a ese código → materia con el mismo nombre (se **adopta**) → se crea. Se pregunta al estudiante (aviso `subject`) solo si el nombre es un **código** («03110107_0311714») o se parece ≥ 80 % a otra materia.

### Decisiones nuevas (Leo: revisa)

| # | Decisión | Por qué |
|---|---|---|
| 11 | «¿Es un código o un nombre?»: sin espacios, solo letras, números y `_ . -`, y con al menos un número | Moodle manda `CATEGORIES` con el código del curso («03110107_…») y a veces el nombre. Un nombre con espacios nunca se pregunta. Es una heurística: un nombre de una palabra con número («Calculo2») se tomaría por código |
| 12 | Una materia con el mismo nombre se **adopta** (queda ligada al código) en vez de crear otra | Evita «Redes» y «Redes (2)» al conectar Moodle por primera vez si ya tenías la materia a mano |
| 13 | Al fusionar o desasignar una materia, la **copia de Moodle** de sus tareas también cambia de materia | Si no, la siguiente sincronización creía que editaste la tarea y avisaba «Cambió en Moodle» en falso. Hay una prueba con PostgreSQL |
| 14 | `Subject.moodleCourseCode` no se puede fijar por HTTP | Si el cliente pudiera, podría «secuestrar» el código de un curso. Hay prueba de asignación masiva |
| 15 | Sin regla ni llamada al `PUT` tras borrar una materia de Moodle, la siguiente sincronización la **recrea** (con aviso) | Es el comportamiento seguro por omisión («recreate»); la ventana 27 debe llamar al `PUT` para evitarlo |

### Pruebas (reales; PostgreSQL desechable en un contenedor propio, tu base de Docker no se tocó)

| | Resultado |
|---|---|
| **Vitest completo** (memoria + PostgreSQL) | **666 pruebas, todas correctas**; `tsc --noEmit` limpio. (392 al cierre de la § 2 quater) |
| `moodle.courses.test.ts` | 70 (35 + 35): reglas por curso, aviso «Materias», fusionar sin avisos falsos, adopción, `assign`/`recreate`, flujo de la ventana 27 |
| `usecases.blackbox.test.ts` — **caja negra** | 96 (48 + 48): organizar el semestre, ciclo de vida de una tarea, borrar materia (fusionar / dejar sin materia / reasignar / cancelar), bordes de fecha (bisiestos), hora, prioridad y título (250/251), edición parcial «todo o nada», **concurrencia** (25 altas a la vez, nombres duplicados a la vez, un aviso resuelto por 6 peticiones a la vez → exactamente un 200, y 3 sincronizaciones a la vez) |
| `review.service.test.ts` — **caja blanca** | 52: cada rama de `ReviewService` y `CourseService` con el reloj inyectado: borde exacto del borrado automático (−1 ms / exacto), idempotencia, materias y tareas desaparecidas entre el aviso y la decisión, una cuenta no borra lo de otra |
| `security.test.ts` — **seguridad** | 52 (memoria + PostgreSQL en el aislamiento): CORS, entradas hostiles, asignación masiva, secretos, aislamiento entre cuentas |
| `pg.repositories.test.ts` | +4: repositorio de cursos, código único por cuenta, copia de Moodle al fusionar y migración 006 idempotente |
| `docs/tecnica/auditoria/api-blackbox.sh` (curl contra un servidor propio con BD propia) | **99/99** (la misma cifra de la segunda ronda; ninguna regresión) |
| `docs/tecnica/auditoria/security-persistence.cjs` (**servidor real**, nuevo) | **46/46**: ver abajo |

### Prueba de persistencia (servidor real, no en memoria)

El script levanta PostgreSQL y el backend de verdad (con `schema.sql` + `seed.sql` y después las 6 migraciones, igual que Docker Compose), crea datos y los compara antes y después:

| | Resultado |
|---|---|
| **Matar el servidor de golpe** (`taskkill /F`, sin apagado ordenado) y reiniciarlo | Materias, tareas, ajustes, avisos, reglas de curso y estado de Moodle **idénticos** (comparación completa del JSON) |
| **Reiniciar la base de datos** (`docker restart`) | El backend se reconecta **solo** y los datos son idénticos |
| Sincronizar de nuevo tras reiniciar | No crea tareas ni avisos; la tarea que borré (lápida) no vuelve |
| La URL de Moodle en la BD | **Cifrada** (no aparece «http» ni el dominio); no sale en el estado ni en el registro del servidor; `GET /moodle/connection` no existe |
| Integridad | Ninguna fila sin `user_id`; 6 migraciones registradas; ninguna tarea manual vinculada a Moodle; ningún UID repetido |

### Prueba de seguridad: CORS y entradas

**CORS (en memoria y contra el servidor real):**

| Comprobación | Resultado |
|---|---|
| El origen del frontend recibe **su** origen (no `*`) | Correcto |
| Origen ajeno, `null`, un dominio que *empieza* como el del frontend (`localhost:8080.evil.example`), otro puerto o `https` en lugar de `http` | **No** se autorizan |
| Preflight del frontend | 204, métodos `GET/POST/PUT/PATCH/DELETE`, cabeceras `Content-Type, Authorization` |
| Preflight de un origen ajeno | No lo autoriza |
| `Access-Control-Allow-Credentials` | Ausente (la cookie de sesión del hito 7 será del mismo origen: no hace falta) |
| `Vary: Origin` | Presente |
| **Límite que hay que entender** | CORS solo protege **a los navegadores**: `curl` o un script llaman igual. Las defensas reales son el aislamiento por cuenta (probado) y la sesión del hito 7 |

**Hallazgos de esta prueba (todos corregidos y con prueba de regresión):**

| Id | Severidad | Hallazgo | Corrección |
|---|---|---|---|
| S-01 | Media | Un cuerpo de más de 100 kB respondía **500** («error inesperado») en vez de un error del cliente; ensuciaba el registro con trazas | `413` con mensaje claro (`errorHandler.ts`) |
| S-02 | Baja | La cabecera `X-Powered-By: Express` anunciaba la tecnología | `app.disable('x-powered-by')` |
| S-03 | Baja | Faltaba `X-Content-Type-Options: nosniff` | Se añade a todas las respuestas |
| O-10 | Baja → resuelta (una instancia) | Dos sincronizaciones simultáneas **duplicaban tareas y avisos** (la prueba lo reprodujo) | Candado por cuenta: la segunda responde `409` |

**Verificado sin hallazgos:** inyección SQL (5 cargas en títulos, nombres, parámetros de consulta, ids de ruta y códigos de curso: se guardan como texto o dan 400/404, nunca 500); XSS guardado (el texto vuelve tal cual, como JSON); JSON roto y tipos equivocados (400 sin traza); asignación masiva (id, cuenta, origen, UID, vínculo con Moodle, archivo, fechas y `moodleCourseCode` se ignoran); ningún token de Moodle en ninguna respuesta; **aislamiento entre cuentas** (404 en tareas, materias y avisos ajenos; no se puede usar una materia ajena al crear una tarea, en una regla de curso, al fusionar o al resolver un aviso).

### Lo que NO se ejecutó (honestidad)

- `docker compose up -d --build` con la imagen nueva: **tu stack de Docker está corriendo con la imagen anterior** y no lo toqué. Al reconstruirlo, el backend aplicará solo las migraciones 005 y 006. Conviene que lo hagas al revisar.
- `ui-flow.cjs` (Playwright): depende del frontend, que no se tocó en esta sesión.
- Ningún cambio de `frontend/` ni de `docker-compose.yml`.

### Lo que falta del hito 4 y de lo siguiente

| Qué | Quién decide |
|---|---|
| CP-006: convertir las archivadas del modelo v0.2 en avisos y retirar `GET /tasks/archived`, `POST /tasks/:id/confirm`, `archived` y `restored` | Leo (`CHANGE_PROPOSALS.md`); se hace **cuando el frontend deje de usarlos** |
| CP-007: importar la hora de Moodle | Leo |
| Hito 5 «Mis cambios»: historial por tarea, `GET /tasks/:id/changes`, `POST /tasks/:id/revert`, `hasLocalChanges` y «fusionar» campo por campo | Siguiente hito del backend |
| Hito 6 (notificaciones), hito 7 (cuentas) | Después |

### Observaciones nuevas (no corregidas)

| Id | Severidad | Qué |
|---|---|---|
| O-15 | Baja | El candado de sincronización es de **una sola instancia**; con varias réplicas (AWS) haría falta uno en la BD |
| O-16 | Info | `MOODLE_COURSE_NAMES` del `.env` sigue vivo como respaldo; conviene retirarlo cuando Configuración → Materias gestione las reglas |
| ~~O-17~~ | Info | **Resuelta (§ 2 sexies):** `errorHandler` conserva `code` y `field` de un `AppError` lanzado |
| O-18 | Info | La heurística código/nombre (decisión 11) puede equivocarse con nombres de una palabra con número |

## 2 sexies. Tercera entrega del hito 4 (2026-12-14): CP-006, CP-007 y cierre

> **Quién:** Claude, sesión Backend (`feature/backend`). Continúa la § 2 quinquies. Leo pidió completar el hito 4 y hacer **la parte del backend** de CP-006 y CP-007 (queda registrado como aprobación en `CHANGE_PROPOSALS.md`). Solo se tocó `backend/` y documentación. Un commit por trozo.

### Qué se hizo

| Trozo | Estado | Detalle |
|---|---|---|
| **CP-006 paso A** · archivo v0.2 → Revisión | **Hecho** | Migración `007_archive_to_review.sql`: cada tarea archivada pasa a un aviso «Ya no está en Moodle» con su fecha real y deja de estar archivada |
| **CP-006 paso B** · retirar los endpoints | **Hecho a medias, a propósito** | `GET /tasks/archived` y `POST /tasks/:id/confirm` siguen respondiendo, con `Deprecation: true` y `Link` hacia `/api/review`. **Se borran cuando el frontend confirme que dejó de usarlos**: borrarlos hoy rompería su pantalla del archivo |
| **CP-007** · hora de Moodle | **Hecho** | La hora se lee en `Settings.timezone` y se guarda en `dueDate`/`dueTime`. Corrige además el día de las tareas importadas (antes se calculaba con la zona del servidor) |
| Corrección | **Hecha** | El aviso «Cambió en Moodle» ya no lista campos que Moodle no cambió (ver B-01) |
| O-17 | **Hecha** | `errorHandler` conserva `code` y `field` de un `AppError` lanzado |

### La migración 007 explicada (para Leo)

```sql
INSERT INTO review_items (user_id, type, task_id, created_at)
SELECT t.user_id, 'missing', t.id, t.archived_at FROM tasks t
WHERE t.archived_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM review_items r WHERE r.task_id = t.id AND r.type = 'missing' AND r.resolved_at IS NULL);
UPDATE tasks SET archived_at = NULL WHERE archived_at IS NOT NULL;
```

- **Qué hace:** por cada tarea archivada crea un aviso `missing` (con la fecha en que se archivó) y le quita la marca de archivada. **No borra nada** ni cambia título, fecha o materia.
- **Consecuencias:** esas tareas siguen fuera de la lista (ahora porque tienen un aviso abierto, no por estar archivadas) hasta que se resuelvan en Revisión. `GET /tasks/archived` queda en `[]`.
- **Idempotente:** si se ejecuta otra vez ya no hay archivadas y no duplica avisos.
- **Cuándo se aplica:** sola, la próxima vez que arranque el backend con la imagen nueva. **No se ejecutó contra tu base real**; se probó en esquemas temporales y contra una BD desechable.

### CP-007: cómo se decide la hora (Leo: revisa)

| # | Decisión | Por qué |
|---|---|---|
| 16 | Moodle manda un instante en UTC; se lee en `Settings.timezone` (por defecto `America/Guayaquil`). Ejemplo: `04:59 UTC del 31` → `30, 23:59`. **El día puede cambiar** | Es lo que el estudiante ve en su aula virtual. Antes `dueDate` salía de la zona del **servidor** (UTC en Docker): una entrega de las 23:59 de Guayaquil aparecía en el día siguiente |
| 17 | Un evento de día completo (`VALUE=DATE`) no trae hora ni cambia de día; una hora «flotante» (sin zona) se lee tal cual | No hay nada que convertir |
| 18 | Si Moodle empieza a mandar la **hora** de una tarea que siempre vino sin hora (mismo día), se completa **sin aviso**, aunque esté completada o editada | Sin esta regla, la primera sincronización tras activar la hora llenaría Revisión con un aviso por cada tarea completada |
| 19 | Si **tú** pusiste una hora (o la quitaste), Moodle no la pisa: aviso con las dos | Es tu decisión |
| 20 | Cambiar `Settings.timezone` re-lee las tareas de Moodle en la zona nueva en la siguiente sincronización | Es coherente con «Moodle es la fuente de verdad». Las que no tocaste se actualizan en silencio |

**Efecto en datos existentes:** las tareas ya importadas cambiarán (en silencio, si no las tocaste) en la primera sincronización tras actualizar: ganan hora y, si estaban corridas un día por la zona del servidor, se corrigen. Las **completadas o editadas cuyo día cambie** sí generarán un aviso «Cambió en Moodle». No se hace ninguna migración de datos para esto.

### Hallazgo B-01 (encontrado por las pruebas nuevas, corregido)

| Id | Severidad | Hallazgo | Corrección |
|---|---|---|---|
| B-01 | Media | Si editabas el título y Moodle **solo cambiaba la fecha**, el aviso «Cambió en Moodle» incluía también el título (tu versión contra la de Moodle, que no había cambiado). «Aceptar lo de Moodle» te lo habría **revertido** | El aviso lista solo los campos que Moodle cambió desde su última copia. Prueba de regresión en `moodle.time.sync.test.ts` |

### Pruebas (reales; PostgreSQL desechable propio, tu base de Docker no se tocó)

| | Resultado |
|---|---|
| **Vitest completo** (memoria + PostgreSQL) | **718/718** (666 al cierre de la § 2 quinquies); `tsc --noEmit` limpio. Sin `TEST_DATABASE_URL`: 557 pasan y **161 se omiten** |
| `moodle.time.test.ts` | 12: conversión por zona, horario de verano, medianoche (`00:00`, nunca `24:00`), fin de año, 29 de febrero, zona inválida |
| `ical.parser.test.ts` | 24 (+5): `due` como día completo, instante UTC, TZID, flotante y sin fecha |
| `moodle.time.sync.test.ts` | 26 (13 + 13): hora en la zona del estudiante, otra zona, día completo, idempotencia, completar la hora sin avisar (tarea sin tocar, completada y con título editado), respeto a la hora del estudiante, cambio de día en una completada, cambio de zona y B-01 |
| `archive.deprecation.test.ts` | 4: cabeceras `Deprecation`/`Link` solo en las dos rutas obsoletas; siguen funcionando con datos antiguos |
| `pg.repositories.test.ts` | +1: migración 007 sobre datos antiguos reales (fecha conservada, sin duplicados, idempotente, aislada por cuenta) |
| `errorHandler.test.ts` | 4 |
| `api-blackbox.sh` contra un servidor propio | **99/99** (sin regresiones) |
| `security-persistence.cjs` contra servidor vivo | **57/57** (46 antes): ahora cubre además M1 (una archivada v0.2 pasa a Revisión al arrancar), M2 (hora importada: `23:59 UTC → 18:59`, `17:00 UTC → 12:00`, día completo sin hora) y M3 (4 sincronizaciones simultáneas: solo 200/409, ningún UID duplicado) |

**No se ejecutó:** `docker compose up --build` con la imagen nueva (tu stack sigue con la imagen anterior y no lo toqué; al reconstruir se aplican las migraciones 005, 006 y 007) ni `ui-flow.cjs` (depende del frontend).

### Migraciones aplicadas a la BD local (2026-12-14, autorizado por Leo)

Leo autorizó aplicar las migraciones en su Docker local. Procedimiento: [`DOCKER.md`](DOCKER.md) § «Aplicar migraciones nuevas…».

| | Antes | Después |
|---|---|---|
| Migraciones registradas | 001–004 | **001–007** |
| Usuarios / materias / tareas / ajustes / conexión Moodle | 1 / 8 / 21 / 1 / 1 | **1 / 8 / 21 / 1 / 1** (idénticos) |
| Tareas de Moodle vinculadas (`linked_to_moodle`) | — | **18 de 18** (las 3 manuales, sin vincular) |
| Tareas archivadas (v0.2) | 0 | 0 → la migración 007 **no cambió ningún dato** |
| `review_items` / `moodle_courses` | no existían | 0 / 0 |
| Estado de Moodle | configurada, modo real | **igual** (la URL cifrada sigue ahí) |

- **Copia de seguridad previa:** `pg_dump` de la BD completa (30 KB), guardada en la carpeta temporal de la sesión: `C:\Users\hp\AppData\Local\Temp\claude\s\997099712089\scratchpad\backup-studyflow-antes-005-007.sql`. **Esa carpeta puede borrarse sola: cópiala a un sitio tuyo si quieres conservarla** (contiene tus datos, incluida la URL de Moodle cifrada).
- **Qué se reconstruyó:** solo el contenedor `studyflow-backend` (imagen nueva con mi rama `feature/backend`). `studyflow-db` y `studyflow-frontend` no se reiniciaron y el volumen no se tocó.
- **Verificado con lecturas** a través de tu frontend (`:8080`): `/health` 200; `/tasks` trae `linkedToMoodle`, `moodleUpdatedAt` y `externalUrl`; `/subjects` trae `moodleCourseCode`; `/review` y `/moodle/courses` devuelven `[]`; `/moodle/status` no contiene ninguna URL; `/tasks/archived` responde con `Deprecation: true`; `X-Content-Type-Options: nosniff`; el log no avisa de falta de clave de cifrado.
- **NO se hizo (a propósito):** **no sincronicé con tu Moodle real.** Esa primera sincronización aplicará CP-007 (hora y corrección de día) y tiene efectos sobre tus 18 tareas reales; lo decides tú (ver la pregunta Q-01 de la bitácora). Tampoco se ejecutó `ui-flow.cjs`.
- **Qué esperar en esa primera sincronización (decisión 7, **corregida el mismo día**):** tus 18 tareas importadas **no tienen copia de lo último que mandó Moodle** (son anteriores a la migración 005), así que no se puede saber qué editaste. Regla para no perder trabajo: una tarea que **se modificó alguna vez** (`updatedAt` posterior a `createdAt`) se trata como **tocada**: Moodle **avisa** («Cambió en Moodle», con tu versión y la suya) en vez de sobrescribirla; una que **nunca** se modificó se actualiza **en silencio**. Las **completadas** siguen completadas. Con CP-007 la hora llega a todas y el día puede corregirse. Peor caso: algún aviso de más (por ejemplo, tareas que la sincronización v0.2 ya había actualizado antes); **nunca una edición perdida**. Desde la segunda sincronización ya hay copia. La corrección se probó (`moodle.legacy.test.ts`, 10 casos con PostgreSQL) y el backend de tu Docker ya la incluye.

### Estado final del hito 4 (backend)

`IMPLEMENTADO` y probado: huella, similitud, Ya no está, Volvió a Moodle, Cambió en Moodle, Materias, reglas por curso, borrado automático, transición del archivo v0.2 (paso A) y hora de Moodle. **Pendiente solo:** borrar físicamente los endpoints obsoletos cuando el frontend deje de usarlos.

### Observaciones nuevas (no corregidas)

| Id | Severidad | Qué |
|---|---|---|
| O-19 | Info | Los endpoints del archivo obsoleto y los campos `archivedAt`, `SyncSummary.archived` y `restored` siguen en la API hasta que el frontend confirme que no los usa. Hay que acordar la fecha de borrado en la bitácora |
| O-20 | Info | `Settings.timezone` aún no se usa para «vencida» ni para recordatorios (hito 6); solo para la importación de Moodle |
| O-21 | Baja | Cada cambio de zona horaria hace que la siguiente sincronización reescriba la fecha y hora de **todas** las tareas de Moodle que no tocaste (sin aviso). Es correcto, pero el frontend debería avisar al cambiar la zona («se re-leerán tus entregas») |

## 2 septies. Sesión Frontend del 2026-12-14: Revisión v0.4 en la interfaz

Resumen: el frontend ya consume `/review`, `/moodle/status` ampliado y `SyncSummary.review`, y rediseña Moodle (pantallas 07, 22–24, 36–40) y el shell (menú lateral y barra de filtros) según Figma. Pruebas reales: 577 pruebas Vitest, `tsc`, `oxlint` y `build` sin errores; caja negra contra la API real (copia del backend en otro puerto) con todas las comprobaciones OK; validación visual en Chrome (tema claro). Detalle, pendientes y avisos al backend: [`REVISION_MOODLE.md`](REVISION_MOODLE.md). Script reproducible: [`auditoria/revision-blackbox.cjs`](auditoria/revision-blackbox.cjs).

### Revisión de fidelidad con Figma (frontend, misma sesión)

Se comparó el código con las capturas de Figma 01, 02, 03, 05, 06, 25, 26, 41, 50 y 52. **Diferencias corregidas:** cabecera de Tareas con un solo botón («Sincronizar Moodle»; «Nueva tarea» sobraba), tablero como carrusel horizontal con panel por columna, pie de columna, barra de filtros en una fila, pie del menú (estado de la API, avatar, campana, ajustes, tema), navegación completa (Inicio, Documentos, Asistente IA), detalle de tarea en dos columnas, pestañas de la lista con icono. **Verificado en Chrome (1366 px, tema claro, API real):** Inicio, Tablero, Documentos, Asistente IA y notificaciones. **No verificado:** vista móvil, tema oscuro y las pantallas nuevas con Moodle conectado. Tabla de pendientes en [`DESIGN_SYSTEM.md`](../diseno/DESIGN_SYSTEM.md) § 6.

**Edición en línea (pantallas 10–12 y 35):** verificada en Chrome contra la API real: selector de fecha y hora, selector de materia con «Crear materia «Rob»» (creó la materia por `POST /subjects` y la asignó) y «Guardar cambios» (el título nuevo y la materia llegaron por `PUT /tasks/:id`). Hallazgo propio corregido: una animación con `transform` en la ventana modal recortaba los selectores flotantes (`position: fixed` queda ligado al elemento animado); las ventanas usan ahora un fundido solo de opacidad. **Arrastre en el tablero:** el autodesplazamiento se probó con pruebas automáticas y simulando eventos en Chrome (el navegador de pruebas no genera arrastres nativos reales ni 60 cuadros por segundo, por lo que la velocidad real no se pudo medir).

Pruebas: 609 de Vitest pasan; `tsc`, `oxlint` y `build` sin errores.

### Integración con el backend del hito 4 (frontend, 2026-12-14)

Tras sincronizar `develop` (PR #24 y #25), se comprobó el frontend contra el backend real: [`auditoria/revision-blackbox.cjs`](auditoria/revision-blackbox.cjs) (la Revisión anterior, todo OK) y el nuevo [`auditoria/backend-integration-check.cjs`](auditoria/backend-integration-check.cjs) (23 comprobaciones, **todo OK**): `PUT /tasks/:id` acepta `completed`; `dueTime` sin `dueDate` → 400; `GET /tasks/archived` → `[]` con `Deprecation` y `Link`; dos sincronizaciones simultáneas → una 200 y una 409 con «Ya hay una sincronización en curso…»; aviso `subject` (`courseCode`, `importedTaskCount`, `taskId: null`); `rename` (409 si el nombre existe, 400 sin nombre), `merge`; `Subject.moodleCourseCode`; `GET/PUT /moodle/courses` (400 con `field`); regla que pasa a `subjectId: null` al borrar su materia. En Chrome (datos reales): renombrar con color, fusionar (queda la regla `assign`) y borrar una materia de Moodle con «Volver a crear» (queda `recreate`). **Cambios del frontend:** Materias reales, segunda pregunta de la pantalla 27, guardar el editor en un solo `PUT`, y retirada del archivo de 2 días. **Hallazgo propio corregido:** al mover una tarjeta el frontend mandaba `completed` con el valor viejo y habría deshecho el `toggle`; ahora solo envía los campos del formulario.

Hallazgos: (1) discrepancia Figma 39 frente al contrato sobre `returned`; (2) el bloque del archivo v0.2 sigue en el frontend hasta que el backend migre las archivadas; (3) `lastSyncSummary` se sobrescribe con una resincronización idempotente. Ninguno es un defecto del backend; requieren decisión de Leo.

## 2 octies. QA de persistencia del frontend con pantallas y PostgreSQL real (2026-12-15)

**Qué se hizo:** el frontend (rama `feature/frontend`, ya con el backend del hito 4) se probó a través de **las pantallas en Chrome**, contra una API y una PostgreSQL **reales y desechables**, comprobando cada cambio de tres formas: en pantalla, con la API y con SQL directo en la base (`docker exec … psql`). Después de cada bloque se **recargó la página** y se **reiniciaron los contenedores** de la API y de la base para demostrar que los datos sobreviven.

**Entorno (no toca nada de Leo):** [`auditoria/docker-compose.qa.yml`](auditoria/docker-compose.qa.yml), proyecto `studyflow-qa`: PostgreSQL 16 (puerto 55433, volumen propio) y el backend **construido desde `backend/` de esta rama** (puerto 3998, migraciones 001–007 aplicadas al arrancar, con el `seed.sql`). El Docker de Leo (`studyflow-db`, `studyflow-backend`, `studyflow-frontend`, puertos 5433/3000/8080) siguió encendido y **no se tocó**. Frontend: `API_PROXY=http://localhost:3998 npm run dev -- --port 5199`. Al terminar se destruyó todo (`docker compose -p studyflow-qa … down -v`).

```bash
export QA_MOODLE_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
docker compose -p studyflow-qa -f docs/tecnica/auditoria/docker-compose.qa.yml up -d --build
cd frontend && API_PROXY=http://localhost:3998 npm run dev -- --port 5199
# BD:  docker exec studyflow-qa-db psql -U studyflow_qa -d studyflow_qa -c "select …"
docker compose -p studyflow-qa -f docs/tecnica/auditoria/docker-compose.qa.yml down -v   # al terminar
```

### Resultados por área (todo verificado en pantalla + API + SQL + tras reiniciar)

| Área | Qué se hizo desde la interfaz | Resultado |
|---|---|---|
| Tareas · crear | Formulario con título, descripción, materia, prioridad, fecha y hora | **OK**: fila exacta en `tasks` (`due_time` `18:30:00`) |
| Tareas · editar | Editor en línea: título, descripción, prioridad, estado y fecha en un solo `PUT` | **OK**: persiste y sobrevive al reinicio de API y base |
| Tareas · completar y mover | Casilla; arrastrar a «Hoy» en el tablero | **OK**: la fecha cambia y `completed` NO se revierte (ver F-01) |
| Tareas · borrar | Papelera con confirmación | **OK**: desaparece de UI, API y SQL |
| Materias | Crear, nombre repetido (409 mostrado en el modal), editar nombre y color, borrar vacía, borrar con tareas (fusionar y «Sin materia») | **OK**; las tareas pasaron a la materia destino / a `null` |
| Ajustes | Cada control de General, Notificaciones y Sincronización (11 ajustes) | **OK**: tras recargar y reiniciar, cada control muestra lo guardado y coincide con `GET /settings` |
| Ajustes → tareas | Prioridad por defecto «Alta» | **OK**: una tarea nueva nace con «Alta» |
| Conexión con Moodle | URL inválida (error mostrado, nada guardado); conectar; «Desconectar» (confirmación) | **OK**: la URL no aparece en pantalla ni en respuestas; al desconectar queda `configured: false` y las tareas importadas se quedan |
| Sincronización | «Sincronizar ahora»: 4 nuevas; segunda con cambios | **OK**: resumen y contadores coinciden con `/moodle/status` |
| Revisión (5 tipos) | Conservar, Descartar (con confirmación), Quedarme con la de Moodle, Aceptar lo de Moodle, Volver a mi versión, Poner nombre con color, Fusionar | **OK**: cada acción cambió la tarea/materia esperada, quedó la lápida del descartado y la regla del curso; contadores del menú a 0 |
| Fallos | API caída con la página abierta; API caída al abrir; recuperación con «Reintentar» | Ver F-02 y F-03 (corregidos); la recuperación **OK** |
| Tarea borrada en otra pestaña | Guardar el editor sobre una tarea ya borrada | Ver F-05 (corregido) |

### Hallazgos del frontend y su corrección (con prueba automática cada uno)

| Id | Gravedad | Qué pasaba | Corrección |
|---|---|---|---|
| F-01 | Alta (latente) | Al mover una tarjeta de columna, el frontend enviaba `completed` con el valor viejo y podía **deshacer** el cambio de estado, ahora que el `PUT` lo acepta | Solo se envían los campos del formulario (hecho antes de esta QA; comprobado de nuevo) |
| F-02 | Alta | Tras sincronizar, una tarea que pasó a «Ya no está» salía como **«Tarea no disponible»** en Revisión: `useReview` leía una lista de tareas vieja (cierre obsoleto) y no pedía la tarea oculta con `GET /tasks/:id`. Pasaba en la misma sesión de la sincronización | `useReview` lee la lista más reciente (`useRef`). Prueba de regresión en `useReview.test.tsx` |
| F-03 | Alta | Un error al dibujar cualquier pantalla dejaba la **página en negro** sin explicación (se vio con un fallo de HMR) | `ErrorBoundary` en `main.tsx`: muestra «Algo salió mal» con «Reintentar» y «Recargar» |
| F-04 | Media | Con el servidor caído, la interfaz seguía diciendo «API conectada» hasta 30 s (el sondeo) mientras las acciones fallaban | Un fallo de red o 502/503/504 avisa a `useServerStatus`, que comprueba **al momento** (252 ms medidos). La comprobación `/health` no avisa (evita un bucle). Pruebas en `client.test.ts` y `useServerStatus.test.tsx` |
| F-05 | Media | Guardar una tarea ya borrada mostraba «No se encontró la tarea con id: '25d1…'» (id interno) y el editor seguía abierto | El 404 se muestra sin id y con la causa probable; `useTasks` vuelve a leer la lista (el editor se cierra solo) y conserva el mensaje. Pruebas en `client.test.ts` y `useTasks.test.tsx` |
| F-06 | Media | Abrir la app con el servidor caído dibujaba un **tablero vacío** («Nada vencido. Vas al día.») | Estado de error en lugar del tablero (con «Reintentar» del aviso superior cuando no hay conexión) |
| F-07 | Media | Una búsqueda sin coincidencias decía «No tienes tareas pendientes. Buen momento para planificar la semana» | Pantallas **49** («Sin resultados para «…»», «Limpiar búsqueda y filtros», subtítulo «0 de N pendientes coinciden») y **48** («Aún no tienes tareas» / «Nueva tarea» / «Conectar Moodle») según Figma. Pruebas en `TasksEmptyStates.test.tsx` |
| F-08 | Baja | El aviso verde «Tarea creada…» se quedaba suelto en otras secciones (p. ej. Moodle) | Solo se muestra en Tareas |
| F-09 | Baja (accesibilidad) | Tras sincronizar, los avisos de «Conservaste/Descartaste…» nunca llegaban al lector de pantalla porque el de la sincronización tenía prioridad | Manda el aviso más reciente |

### Observaciones (no son defectos del frontend)

- **O-F1.** La interfaz exige `https://` para la URL de Moodle (regla de seguridad correcta), así que **no se puede conectar el calendario de ejemplo `http://localhost…` desde la pantalla**; para las pruebas se conectó con `PUT /moodle/connection` y todo lo demás (guardar, desconectar, sincronizar, revisar) se hizo desde la interfaz.
- **O-F2.** El `seed.sql` trae una tarea importada (`source: moodle`, `aaaaaaa4…`) que no está en el calendario de ejemplo: la **primera sincronización** genera por eso «1 por revisar» («Ya no está»). Es esperado con ese seed.
- **O-F3.** La sincronización «al abrir la app» (`syncOnOpen`) se guarda pero **no se ejecuta** (pendiente, fuera de este hito).
- **O-F4.** El selector «Prioridad automática» se guarda pero el backend aún no la usa (ya anotado por backend).
- **O-F5.** Las pruebas de color+nombre en un solo gesto desde un script fallaron al principio por no esperar al repintado; hechas como lo haría una persona, funcionan (no era un defecto).

### No cubierto en esta ronda (honestidad)

Vista móvil, accesibilidad por teclado completa, carga lenta real (los esqueletos se cubren con pruebas, no se vieron con una red lenta), y «Mis cambios» (sigue con datos de ejemplo hasta el hito 5 del backend). La URL de un Moodle real no se usó (Q-01).

### Verificación final

`tsc`, `oxlint` y `npm run build` sin errores; **660 pruebas de Vitest** (53 archivos) pasan.
## 2 octies. Cierre del hito 4 (2026-12-15): Zod, PostgreSQL local y E2E

> **Quién:** Claude, sesión Backend (`feature/backend`). Leo pidió: aplicar Zod, preparar el E2E con Playwright y probar la persistencia con el PostgreSQL instalado (no solo Docker, donde parte de las pruebas se omitía). Todo con commits pequeños.

| Trozo | Estado | Detalle |
|---|---|---|
| Pruebas con PostgreSQL local | **Hecho** | `npm run test:pg`: 728/728 antes de Zod, 779/779 después (todas, sin omitir). Base desechable `studyflow_test_claude` |
| Hallazgo PostgreSQL 18 | **Corregido** | `ON DELETE RESTRICT` → `23001`; borrar una materia con tareas daba 500 (ahora 409) |
| Persistencia y seguridad en servidor real | **Hecho** | `security-persistence.cjs --local`: **57/57** (persistencia tras matar el servidor y cortar la BD, cifrado, integridad, CORS, migraciones, sincronizaciones simultáneas) |
| Zod | **Hecho** | `backend/src/schemas/`: tareas, materias, ajustes, conexión Moodle, reglas de curso y resolver avisos. +51 pruebas. Mismos mensajes, códigos y orden de errores |
| Campos desconocidos | **Resuelto (CP-009, variante «avisar y seguir»)** | Se siguen descartando (O-08), pero la respuesta lleva `X-Ignored-Fields` con los nombres ignorados. +34 pruebas (incluye el objeto anidado `settings.reminderDelivery`, corregido el 2026-12-15 antes del PR #28: antes daba 400 y el aviso solo miraba el primer nivel). Rechazar con 400 queda como interruptor apagado (`REJECT_UNKNOWN_FIELDS`) |
| E2E (Playwright) | **Infraestructura lista** | `e2e/`: pila aislada y 4 pruebas de humo (4/4). Faltan los flujos de usuario (esperan selectores estables del frontend) |

### Lo que conviene entender
- **Zod valida la FORMA** (¿es texto?, ¿es una de estas opciones?, ¿no sobran campos?). Las **reglas de negocio** (la materia existe, el título es obligatorio al crear, no se puede poner hora sin fecha) siguen en los servicios, que leen los datos ya validados.
- **Qué NO cambió:** ningún código HTTP, campo ni mensaje del contrato. Los 728 tests existentes pasaron sin tocarlos; eso es la prueba de que la sustitución no cambió el comportamiento. Los identificadores mal formados en la ruta siguen dando **404** (no 400), como dice el contrato.
- **Campos de más:** no hacen fallar nada (decisión O-08), pero ya no se pierden en silencio: la cabecera `X-Ignored-Fields` los lista (CP-009). Un `dueDat` mal escrito crea la tarea sin fecha **y** avisa.
- **El E2E no toca tu Docker:** levanta su propio backend (:3211), su propio frontend (:5273) y un Moodle falso (:3212) contra una base que crea y borra. Cada prueba empieza con `seed.sql`.

### Cómo reproducirlo
```bash
cd backend && npm run test:pg                                  # 779/779 con PostgreSQL local
node docs/tecnica/auditoria/security-persistence.cjs --local   # 57/57
cd e2e && npm install && npm run install:browsers && npm test  # 4/4
```

### Pendiente de esta entrega
- Probar la pila **Docker** de Leo con el código nuevo (Leo la levantará): reconstruir el backend con `zod` (`package-lock.json` ya lo incluye) y repetir `api-blackbox.sh` y `security-persistence.cjs` sin `--local`.
- Q-16 y Q-17 de la bitácora.

## 2 nonies. Frontend: correcciones de diseño v0.5 y preparación para integrar el backend (2026-12-16)

**Qué se hizo:** se aplicó al código el traspaso «correcciones de diseño v0.5» (Figma, pantallas 59–73) y se prepararon los endpoints que el backend aún no implementa. Entorno de pruebas: el mismo `docker-compose.qa.yml` (PostgreSQL 16 y API construidos desde `backend/` de esta rama, puertos 55433 y 3998); el stack de Leo no se tocó.

**Verificado en Chrome contra el backend real (PostgreSQL):**
| Punto | Comprobación | Resultado |
|---|---|---|
| 5-6 ancho estable | Ancho de la cabecera en Tablero, Lista y Calendario | `1356 px` en las tres (sin saltos); `<main>` es el único contenedor con scroll y tiene `scrollbar-gutter: stable` |
| 3 cabecera fija | Desplazar 400 px en Pink Floyd | `data-scrolled` sale al bajar y se va al volver; fondo `rgba(6,7,12,0.78)` con `blur(40px)`; arriba, transparente |
| 4 y 4b tablero | Orden de hijos de cada columna | «Añadir tarea» es el **primer** hijo tras la cabecera en Hoy, Próximas y Sin fecha; Vencidas y Completadas no lo tienen |
| 2 descripción | Texto de 30 líneas en el editor | 4 filas, `resize: none`, `overflow-y: auto`; la ventana **no crece (0 px)**; «Ampliar» abre la ventana grande |
| 1 recordatorio | «Personalizado…» → 27 oct 20:00; guardar; recargar; reabrir | Cabecera «Avisarme el jue 29 oct · 20:00»; sin atajos; el día 31 (posterior a la entrega) muestra el error y no guarda; tras recargar sigue «Mar 27 oct · 20:00» |

**Hallazgos y decisiones:**
- **F-10 (corregido):** el aviso «El aviso no puede ser posterior…» salía **dos veces** (junto al campo y en el cuadro de error de arriba). Ahora solo junto al campo.
- **F-11 (corregido):** la ventana «Ampliar» mostraba el título de la tarea como rótulo de acento en mayúsculas; Figma 59 lo pone debajo del título, en texto discreto.
- **D-1 (decisión mía, a confirmar con Leo):** la nota «Las tareas completadas se borran solas 24 horas después…» (Figma 02) está escrita pero **oculta** (`PENDING.completedAutoDelete`): el backend no borra nada todavía y decirlo sería engañar a la persona.
- **D-2:** «Completado · histórico» ya se llama así, pero **calcula con las tareas que existen**: cuando el backend borre las completadas, el porcentaje bajaría. Hasta CP-011 la etiqueta promete más de lo que la cuenta cumple.
- **D-3:** el recordatorio «Personalizado» usa la zona horaria **del navegador** (Q-11 sigue abierta).
- **Infraestructura:** tras sincronizar el árbol, el `node_modules` del frontend quedó corrupto (Vitest fallaba con «failed to find the current suite» en todos los archivos); se arregló con `npm ci`. Fallo intermitente de la primera ejecución tras muchos cambios de archivo: se repite y pasa.

**No cubierto:** móvil, pantallas de cuenta y recuperar contraseña (no hay autenticación ni correo: CP-012), `ListFilter`/`SettingsNav`/`ReviewTabs`/`BrandMark`/`ModalFooter` como componentes separados (hoy son código dentro de otros), el atributo `role="tablist"` del selector de vista que pide el traspaso, y la revisión visual en tema claro de las pantallas nuevas (se vieron en Pink Floyd).

**Verificación:** `tsc`, `oxlint` y `npm run build` sin errores; **731 pruebas de Vitest** (63 archivos).
## 2 nonies. Las pruebas de PostgreSQL ya no se omiten (2026-12-16)

> **Quién:** Claude, sesión Backend (`feature/backend`), tras sincronizar con `develop`. Leo pidió que las 166 pruebas de PostgreSQL **no se salten**.

| Qué | Detalle |
|---|---|
| Problema | Sin `TEST_DATABASE_URL`, `npm test` daba «verde» con 166 pruebas **omitidas**: PostgreSQL no se había probado y el resultado no lo decía |
| Arreglo | `backend/vitest.config.ts` + `src/testing/pg.globalSetup.ts` + `scripts/pg-test-db.cjs`: antes de empezar se localiza o crea la base de pruebas (`TEST_DATABASE_URL` o `DB_*` del `.env` → `studyflow_test_claude`). **Sin PostgreSQL, la ejecución falla** con instrucciones (exit 1). Omitir exige pedirlo: `SKIP_PG_TESTS=true` |
| Guarda | `src/testing/pg.guard.test.ts`: si PostgreSQL no está activo y no se pidió omitir, hay una prueba en **rojo**; también comprueba que la base no sea `studyflow_dev` |
| Pruebas nuevas | `src/validation.persistence.test.ts` (19 × 2: memoria y PostgreSQL): cuerpos inválidos que no escriben, campos desconocidos avisados y no guardados, `reminderDelivery` anidado, persistencia tras «reiniciar» la API, bordes de texto y 20 creaciones simultáneas |
| Resultado | `npm test` sin variables: **28 archivos, 854 pruebas, 0 omitidas** (PostgreSQL 18.6 local). Con `SKIP_PG_TESTS=true`: 647 pasan y 169 se omiten, con aviso |

**Fallo intermitente de Vitest en Windows (no del código):** a veces un archivo recién creado o modificado falla en su primera ejecución con *«Vitest failed to find the runner»* o *«Cannot read properties of undefined (reading 'config')»*, aunque el código esté bien; al repetir pasa. Si ves ese error en **todos** los archivos, repite antes de buscar una causa en tu código. Si un archivo tiene un error real al recolectar pruebas, Vitest puede mostrar ese mismo texto engañoso.

**Impacto en las otras sesiones:** quien corra `npm test` en `backend/` necesita PostgreSQL (el `.env` de la raíz con `DB_*`, o `TEST_DATABASE_URL`, p. ej. la base de `docker-compose.qa.yml`). Si no, falla a propósito.

## 2 decies. CP-006 paso B y 404 sin id (2026-12-16)

> **Quién:** Claude, sesión Backend. El frontend confirmó (Q-09) que dejó de usar el archivo de 2 días; Leo pidió retirarlo y actualizar el backend según lo que el frontend implementó.

| Qué | Estado | Detalle |
|---|---|---|
| `GET /tasks/archived`, `POST /tasks/:id/confirm` | **Retirados** | Rutas, controlador, servicio y middleware `Deprecation` borrados. Ahora dan `404` (`archive.retired.test.ts`) |
| `Task.archivedAt`, filtro `archived`, `ArchivedTask` | **Retirados** | También la lógica de «reapareció tras archivarse» de la sincronización |
| `SyncSummary.archived`/`restored` | **Retirados** | Ya no vienen en el JSON |
| `Task.confirmedAt` | **Se conserva** | Significa «conservada el…» (aviso `returned`); quitarlo rompería esa regla |
| Columna `tasks.archived_at` | **Queda sin uso** | Borrarla es una migración destructiva: se propone aparte. La migración 007 y su prueba siguen funcionando |
| 404 sin id interno | **Hecho** | Tareas, materias y avisos (`notFound.messages.test.ts`) |
| `seed.sql` con tarea de Moodle; mensaje único al guardar una URL | **No se cambia** | Peticiones opcionales del frontend: la primera es decisión de Leo; la segunda es una defensa a propósito (CP-004) |

**Pruebas:** `npm test` con PostgreSQL 18.6 local: **858/858**, 0 omitidas; `tsc` limpio. El fallo intermitente de Vitest descrito en § 2 nonies también afecta a la **primera ejecución de un archivo nuevo**: se repite y pasa.

## 2 duodecies. Cierre del hito 4 y hito 5 (2026-12-17): recordatorios, completadas a las 24 h, «Mis cambios» y Moodle real

> **Quién:** Claude, sesión Backend. Leo aprobó CP-010 y CP-011 con condiciones, aplazó CP-012, fijó Q-05 (3 000) y pidió el hito 5 y probar con el Moodle real en una base aislada.

| Trozo | Estado | Detalle |
|---|---|---|
| CP-010 | **Hecho** | `reminders` (≤ 262 800 min = 6 meses, ≤ 10 valores) y `reminderAt` (con zona, `createdAt <= reminderAt <= límite` en `Settings.timezone`) → `400` con `field`. Migración 008 |
| CP-011 | **Hecho** | `completedAt`, `account_stats` con triggers atómicos, `purgeExpiredCompletedTasks` + temporizador aparte, `GET /api/stats`. Las ya completadas: `completed_at` = hora de la migración |
| Q-05 | **Hecho** | `description` ≤ 3 000 solo al crear a mano o al cambiarla; nunca al importar ni al editar otro campo |
| Hito 5 (CP-008) | **Hecho** | Migración 009, `ITaskChangeRepository`, `hasLocalChanges`, `/changes`, `/revert`, máx. 10 versiones, purga al completar/borrar, se conserva al desvincular |
| CP-012 | **Aplazada** | Hasta terminar este hito y la autenticación (D-02) |
| Moodle real (Q-01, Q-02) | **Hecho, aislado** | 18 eventos, todos UTC; `CATEGORIES` = código `N_N_N`; sin `URL` (enlace solo en 2 descripciones). Ver bitácora y [`moodle-real-aislado.cjs`](auditoria/moodle-real-aislado.cjs) |

**Orden de verificación (todo ejecutado):**
1. Unitarias (reglas puras, esquemas, parser, middlewares): **166/166**.
2. Caja blanca (servicios, repositorios, reglas, job de 24 h con reloj inyectado): **240/240**.
3. Caja negra (HTTP, códigos, `field`, `400`/`409`): **558/558**.
4. PostgreSQL real con `SKIP_PG_TESTS=false`, **0 omitidas**: **1042/1042** (PostgreSQL 18.6). Servidor real: `security-persistence.cjs` (Docker) **69/69**, incluida la purga a las 24 h reiniciando el servidor, y `api-blackbox.sh` **99/99** (backend y base propios).
5. `npm run build` limpio y E2E de humo **4/4**.

**Decisiones de diseño que conviene conocer**
- **Sin desfase de zona horaria:** `reminderAt` es un instante (el cliente lo manda con zona, el servidor lo guarda y devuelve en UTC); la fecha límite se lee en `Settings.timezone`, que el cliente conoce con `GET /api/settings`. Misma regla en los dos lados.
- **Contador atómico:** lo mantiene un trigger de PostgreSQL (misma transacción que la tarea); en memoria, el repositorio. Borrar nunca baja el contador; solo desmarcar.
- **Puertos y reglas puras:** `IStatsRepository`, `ITaskChangeRepository`; las reglas no importan Express ni SQL; el caso de uso de purga recibe `now`; el temporizador solo ejecuta una función.
- **Fallo intermitente de Vitest:** `npm test` reintenta (hasta 3 veces) **solo** ante la firma conocida del propio ejecutor (§ 2 nonies); nunca ante un fallo real.

## 2 terdecies. Frontend integrado con CP-008, CP-010, CP-011, Q-05 y Q-11 (2026-12-17)

El frontend deja de usar ejemplos para «Mis cambios», recordatorios y el borrado a las 24 h (`PENDING.taskChanges`, `taskReminders` y `completedAutoDelete` en `false`; `notifications` sigue en ejemplo, hito 6). Cambios en `frontend/`; no se tocó `backend/`.

| Verificación | Cómo | Resultado |
|---|---|---|
| Unitarias y de componentes | `npx vitest run` en `frontend/` (incluye `reminderIssue`, `descriptionExceedsLimit`, `computeHistoricProgress`, `timezonePatch`, `useStats`, `useTimezoneSync`, editor, formulario, Inicio) | 793/793 |
| Tipos, lint y build | `tsc -b`, `oxlint`, `npm run build` | limpios |
| Integración (caja negra) con PostgreSQL real | [`frontend-integration-check.cjs`](auditoria/frontend-integration-check.cjs) contra el compose QA (`studyflow-qa`, :3998), **en base recién creada** | 41/41 |
| E2E Playwright | `e2e/tests/integracion-hito.spec.ts` + humo, base `studyflow_test_e2e` dentro del PostgreSQL QA | 17/17 |
| Navegador (Chrome) contra la API real | zona horaria, recordatorio válido e inválido, descripción 3 000/3 001, histórico, «Mis cambios» y reversión | correcto, con el defecto F-12 corregido |

**Hallazgo F-12 (frontend, corregido):** tras «Volver a mi versión» el editor conservaba el título de Moodle en el formulario y «Guardar cambios» quedaba activo: habría sobrescrito lo restaurado. Los ejemplos lo ocultaban porque no devolvían una tarea. Corregido (el formulario toma la tarea restaurada) y cubierto por `TaskEditorModal.revert.test.tsx`; el historial se vuelve a leer porque el backend lo conserva.

**Cómo repetirlo:** `docker compose -p studyflow-qa -f docs/tecnica/auditoria/docker-compose.qa.yml up -d --build` (con `QA_MOODLE_KEY` aleatoria), luego `QA_FEED=<ruta de qa-moodle-sample.ics> node docs/tecnica/auditoria/frontend-integration-check.cjs` y, desde `e2e/`, `npx playwright test` con `DB_*` apuntando a `localhost:55433`. Al terminar, `docker compose -p studyflow-qa … down -v --rmi local`. El script asume una base recién sembrada.

## 3. Observaciones pendientes (no corregidas)

No se corrigieron porque cambian el contrato, necesitan una decisión de Leo o son de un hito futuro. Las que tocan el contrato están en [`CHANGE_PROPOSALS.md`](../colaboracion/CHANGE_PROPOSALS.md).

| Id | Severidad | Qué | Por qué no se corrigió | Dónde |
|---|---|---|---|---|
| ~~O-01~~ | Media (futura) | **Resuelta el 2026-12-14 (CP-004, § 2 ter).** ~~**SSRF:** `PUT /moodle/connection` y `POST /moodle/connection/test` aceptan cualquier `https://` y el servidor la descarga, incluso IP privadas (`https://10.x`, `https://127.0.0.1:5432`) o nombres internos (`https://db`). `POST /moodle/connection/test` con `{ url }` responde mensajes distintos según el fallo (no conecta, código HTTP, no es un calendario), lo que permite explorar la red interna. Hoy hay una sola cuenta local; importa al abrir cuentas (hito 10) y al desplegar en AWS (hito 13)~~ | — | CP-004 |
| ~~O-02~~ | Baja | ~~`GET /tasks?completed=foo` (o `TRUE`) se trata como `false` en lugar de `400`~~ | **Resuelta el 2026-12-14** (CP-003, § 2 ter) | CP-003 |
| ~~O-03~~ | Baja | ~~`GET /api/moodle/connection` existe en el backend y no en el contrato; las etiquetas `NUEVO` de ajustes y conexión siguen sin pasar a `IMPLEMENTADO`~~ | **Resuelta el 2026-12-14** (Leo aprobó CP-002): contrato actualizado y endpoint retirado | CP-002 |
| O-04 | Baja | El formulario de la URL de Moodle exige `https`, así que el calendario de ejemplo local (`http://localhost:3000/...`) solo se puede conectar por la API. Es correcto para producción | Decisión de producto; el script `ui-flow.cjs` lo hace por la API | — |
| ~~O-05~~ | Baja | ~~Con el backend caído, la app muestra «Error del servidor (502)» y métricas en 0, no el estado «Sin conexión» de la pantalla 51~~ | **Resuelta el 2026-12-14**: diseñada en Figma e implementada (§ 2 ter). Queda: las métricas siguen en 0 si nunca hubo conexión | Contrato § 6.5 |
| ~~O-06~~ | Baja | ~~No hay límite de longitud en el título (se aceptó un título de 10 000 caracteres)~~ | **Resuelta el 2026-12-14**: máximo 250 (ver § 2 bis). Descripción y nombre de materia siguen sin límite | CP-005 |
| ~~O-08~~ | Baja | ~~Los campos desconocidos en el cuerpo se ignoraban en silencio~~ | **Resuelto por CP-009:** se descartan y se notifican en `X-Ignored-Fields`; ver contrato § 1.5 y revisión correctiva § 6 | CP-009 |
| O-09 | Baja | Sin conexión, la ventana de detalle de una tarea tampoco se abre (el `<fieldset disabled>` desactiva también ese botón) | Se puede abrir en solo lectura más adelante; hoy se prioriza no perder lo escrito | Pantalla 51 |
| O-07 | Info | `restart: unless-stopped` en `db` + scripts de `docker-entrypoint-initdb.d` que fallan = el contenedor se reinicia **sin** volver a inicializar y puede quedar `healthy` con un esquema incompleto. Si ocurre, inspecciona logs y `schema_migrations`; no borres el volumen de desarrollo. Reproduce una inicialización limpia solo con un proyecto de pruebas aislado | Comportamiento de la imagen de PostgreSQL | `DOCKER.md` |

## 4. Cómo reproducir con seguridad (actualizado 2026-12-15)

Usa el worktree de la rama que se audita; esta receta no cambia de rama. El compose de desarrollo conserva su volumen. No ejecutes `docker compose down -v` sobre ese stack: elimina la base local.

```bash
# Desarrollo local; conserva los datos existentes
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 db backend

# Pruebas backend: base desechable studyflow_test_claude, nunca studyflow_dev
cd backend && npm run test:pg

# Pruebas frontend
cd frontend && npm test && npm run lint && npm run build

# Caja negra y Playwright solo contra una pila/base de prueba aislada
bash docs/tecnica/auditoria/api-blackbox.sh
```

Para la migración desde una BD antigua se inicializó un PostgreSQL aparte con `schema.sql` y `seed.sql` del commit `2f1db64` (antes de las cuentas), se añadió una tarea y se arrancó el backend nuevo contra él: aplica 001–004 y la tarea sigue, asignada a la cuenta por defecto.

**Nota del entorno de la auditoría:** el contenedor de la auditoría sale a internet por un proxy con certificado propio, así que las imágenes se construyeron con un archivo de compose adicional (fuera del repositorio) que añade ese certificado. No afecta a nadie más: en un equipo normal basta con los comandos de arriba.

## 5. Qué conviene entender (para Leo)

1. **Integrar es una prueba en sí misma.** Cada lado pasaba sus pruebas por separado; los fallos aparecieron al juntarlos y arrancar desde cero (A-01, A-06). Por eso la CI debería levantar PostgreSQL y ejecutar todo junto.
2. **Una prueba omitida no es una prueba que pasa.** «37 skipped» escondía un esquema roto.
3. **Los interruptores temporales (mocks) necesitan dueño y fecha de retirada.** Si no, se quedan encendidos cuando ya no hacen falta.
4. **Revisa que cada hallazgo quede cerrado con evidencia.** A-01 se corrigió después de integrarse el cambio que lo introdujo; el estado posterior está documentado en `DOCKER.md`.

## 6. Revisión correctiva de `develop` (2026-12-15)

**Base revisada:** `develop` en `e4067fb`, con los PR #27 (frontend) y #28 (backend) integrados.

- **CP-009, campo desconocido anidado:** `PUT /api/settings` con `reminderDelivery.extra` respondía `400`, aunque el contrato establece «avisar y seguir». La rama permisiva ahora descarta ese campo y devuelve `X-Ignored-Fields: reminderDelivery.extra`; en `REJECT_UNKNOWN_FIELDS=true` lo rechaza con `400`. Los nombres se validan según la variante `fixedTime` o `window`.
- **Regresión cubierta:** pruebas del esquema en ambos modos, aviso de rutas anidadas y petición HTTP que confirma el valor guardado y la cabecera.
- **Documentación sincronizada:** README y estado de Moodle, instrucciones de pruebas, estado de coordinación, contrato CP-009, arquitectura y guía Docker. Se retiró la instrucción de borrar el volumen de desarrollo y la receta que apuntaba pruebas backend a `studyflow_dev`.
- **Pruebas del backend:** `npm test` — 634 pasan; 166 de PostgreSQL se omiten porque no hay servidor disponible. `npm run build` pasa.
- **Pruebas del frontend:** `npm test` — 660 pasan; `npm run lint` y `npm run build` pasan.
- **Límite de esta verificación:** `npm run test:pg` termina con `ECONNREFUSED`; Docker tampoco está disponible. Esta auditoría no pudo repetir PostgreSQL, caja negra ni E2E.
