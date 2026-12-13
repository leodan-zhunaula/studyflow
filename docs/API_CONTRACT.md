# Contrato de la API — StudyFlow

> Contrato entre el **frontend** (Claude) y el **backend** (Antigravity). Ningún agente lo modifica por su cuenta: los cambios siguen el protocolo de [`AGENT_RULES.md`](AGENT_RULES.md) y quedan registrados en [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md).
>
> Etiquetas: `IMPLEMENTADO` (existe en el código de `develop` y está cubierto por pruebas), `NUEVO` (lo pide el rediseño y aún no existe), `PENDIENTE` (forma o regla que además depende de una decisión abierta), `POR VERIFICAR`.
>
> **Estado de aprobación.** Lo marcado `IMPLEMENTADO` describe el comportamiento actual de la API. Todo lo marcado `NUEVO` es una **propuesta**: no está aprobado. Fusionar este documento solo lo establece como punto de partida. Antes de implementar cada parte `NUEVO`, Leo (propietario del proyecto) debe aprobarla al inicio del hito correspondiente. Lo marcado `PENDIENTE` depende además de una decisión de `CHANGE_PROPOSALS.md` y **no debe implementarse** hasta que esa decisión se tome (ver § 7).

---

## 1. Convenciones generales

### 1.1 Base URL
- Todas las rutas cuelgan de **`/api`** (`IMPLEMENTADO`).
- En desarrollo, el frontend llama a `/api/...` en su propio origen (Vite, `:5173`) y Vite lo reenvía a `http://localhost:3000`. El frontend **no** conoce la URL del backend.
- En producción: `PENDIENTE` (despliegue en AWS, hito 13). La regla recomendada es servir frontend y API en el mismo dominio, para conservar `/api` y la cookie de sesión del mismo origen.

### 1.2 Formato
- Cuerpos en **JSON** (`Content-Type: application/json`), en UTF-8.
- Un JSON mal formado responde `400 { "error": "Formato JSON inválido en el cuerpo de la solicitud." }` (`IMPLEMENTADO`).

### 1.3 Nomenclatura
- Campos en **camelCase** en la API y **snake_case** en la BD. El repositorio traduce entre ambos (`dueDate` ↔ `due_date`).
- Rutas en minúsculas, con recursos en plural (`/tasks`, `/subjects`). Las acciones que no son CRUD van como subruta con verbo (`/tasks/:id/toggle`).
- Ids:
  - En PostgreSQL son **UUID**.
  - Con los repositorios en memoria, los datos semilla usan ids cortos (`web`, `bd`, `task-1`). El frontend debe tratar los ids como **texto opaco**.
  - Un id con formato inválido equivale a "no existe" (`404`), nunca a un `500`.
- Fechas:
  - Día: `"AAAA-MM-DD"` (`dueDate`).
  - Hora: `"HH:MM"` en 24 h (`dueTime`).
  - Instante: ISO 8601 en UTC (`createdAt`, `"2026-12-12T20:58:00.000Z"`).
- "Sin valor" es `null`. Al **enviar**, `""` se acepta como `null` en `subjectId`, `dueDate` y `dueTime`.

### 1.4 Métodos HTTP

| Método | Uso |
|---|---|
| `GET` | Leer. Nunca cambia datos |
| `POST` | Crear o ejecutar una acción (sincronizar, confirmar, resolver) |
| `PUT` | Actualizar campos de un recurso. Solo cambian los campos enviados (semántica parcial, `IMPLEMENTADO` así) |
| `PATCH` | Acciones parciales concretas (`toggle`, `reassign-subject`, marcar como leída) |
| `DELETE` | Borrar. Las opciones van en la **query**, no en el cuerpo |

### 1.5 Respuestas

**Éxito** (`IMPLEMENTADO`): el recurso o la lista **sin envoltorio**.

| Código | Cuándo |
|---|---|
| `200` | Lectura, actualización o acción con cuerpo |
| `201` | Recurso creado (devuelve el recurso) |
| `204` | Éxito sin cuerpo (borrados) |

```json
// GET /api/subjects → 200
[{ "id": "bd", "name": "Bases de Datos", "color": "emerald" }]
```

**Error** (`IMPLEMENTADO`): siempre `{ "error": string }`, con un mensaje en español pensado para mostrarse a la persona.

| Código | Cuándo |
|---|---|
| `400` | Datos inválidos (`ValidationError`) |
| `401` | `NUEVO`: sin sesión o sesión expirada (pantalla 31) |
| `404` | No existe, o pertenece a otra cuenta (`NUEVO`: nunca `403`, para no revelar que existe) |
| `409` | Conflicto con datos existentes (`ConflictError`) |
| `429` | `NUEVO`, `PENDIENTE`: demasiados intentos de inicio de sesión |
| `500` | Error inesperado. El mensaje es genérico y el detalle va solo al log del servidor |
| `502` / `503` / `504` | Fallos de Moodle o de configuración (ver § 3.5) |

```json
// POST /api/tasks con { "title": "  " } → 400
{ "error": "El título de la tarea es obligatorio y no puede estar vacío." }
```

`PENDIENTE` (propuesta P-01 en [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md)): añadir `code` (p. ej. `"VALIDATION"`) y `field` opcionales para marcar el campo con error en los formularios (29, 30, 33). Mientras no se apruebe, el frontend muestra `error` como aviso general.

### 1.6 Autenticación
- **Hoy (`IMPLEMENTADO`):** no hay autenticación. Todos los endpoints son públicos y los datos pertenecen a un usuario implícito.
- **Objetivo (`NUEVO`, hito de cuentas).** Cada punto indica de dónde sale:
  - Correo y contraseña, guardada con hash bcrypt (decidido en `REQUISITOS.md` § v0.4 · 1).
  - Sesión en una **cookie `httpOnly`** (decidido en `REQUISITOS.md` § v0.4 · 1). Propuesta de este contrato: `SameSite=Lax` y `Secure` en producción. El frontend no guarda tokens en `localStorage`.
  - La sesión **expira tras 7 días sin actividad**, según el texto de la pantalla 32; está sin aprobar como regla. La primera petición con la sesión caducada responde `401` y el frontend muestra el diálogo «Sesión expirada» (31).
  - Para que el navegador envíe la cookie, el frontend usa `credentials: 'include'`. Si frontend y API no comparten origen, CORS debe permitir credenciales.
- `PENDIENTE` (decisión D-02 en [`CHANGE_PROPOSALS.md`](CHANGE_PROPOSALS.md)): tabla de sesiones en PostgreSQL o cookie firmada sin estado. La recomendación es tabla de sesiones, porque «Cerrar sesión» invalida de verdad y permite la expiración por inactividad.
- **Transición** (hito «Preparar cuentas», antes del inicio de sesión): el backend asigna todo a una **cuenta por defecto** y la API sigue sin pedir sesión. El contrato de los recursos no cambia: `userId` **nunca** viaja en las peticiones ni en las respuestas. El backend lo toma de la sesión.

### 1.7 Autorización
- Un único rol: **estudiante**, dueño de sus datos (`NUEVO`). No hay administrador.
- Regla general: todo recurso pertenece a un `userId`.
  - Leer, modificar o borrar un recurso de otra cuenta responde **`404`**.
  - Las listas solo incluyen recursos de la cuenta de la sesión.
- Sin sesión, solo responden `POST /api/auth/register`, `POST /api/auth/login` y `GET /api/health`. El resto responde `401`.

---

## 2. Entidades

Los nombres son los de la API (camelCase). La columna «Estado» se refiere a la entidad o al campo.

### 2.1 `Task` (tarea) — `IMPLEMENTADO`

| Campo | Tipo | Estado | Reglas |
|---|---|---|---|
| `id` | string | `IMPLEMENTADO` | Lo genera el backend |
| `title` | string | `IMPLEMENTADO` | Obligatorio; se recorta; no vacío |
| `description` | string | `IMPLEMENTADO` | `""` si no hay. Nunca `null`. En las importadas trae el enlace al aula virtual |
| `subjectId` | string \| null | `IMPLEMENTADO` | `null` = «Sin materia». Si viene, la materia debe existir |
| `priority` | `"low" \| "medium" \| "high"` | `IMPLEMENTADO` | Por defecto `"medium"`. Prioridad automática por cercanía: § 3.4 |
| `dueDate` | string \| null | `IMPLEMENTADO` | `"AAAA-MM-DD"`, fecha real (rechaza el 31 de febrero) |
| `dueTime` | string \| null | `IMPLEMENTADO` | `"HH:MM"`, de 00:00 a 23:59. Exige `dueDate` (también hay un `CHECK` en la BD). Sin hora, vence al final del día |
| `completed` | boolean | `IMPLEMENTADO` | Lo decide el estudiante; Moodle nunca lo cambia |
| `source` | `"manual" \| "moodle"` | `IMPLEMENTADO` | `"manual"` va siempre con `externalUid: null`. Las de Moodle lo tienen |
| `externalUid` | string \| null | `IMPLEMENTADO` | UID del evento iCal; único |
| `archivedAt` | string \| null | `IMPLEMENTADO` (v0.2) | Se **reemplaza** por los elementos de Revisión (§ 2.6). Ver § 5.2 |
| `confirmedAt` | string \| null | `IMPLEMENTADO` (v0.2) | Igual que `archivedAt` |
| `createdAt`, `updatedAt` | string ISO | `IMPLEMENTADO` | Los pone el backend |
| `reminders` | number[] \| null | `NUEVO`, `PENDIENTE` | Antelación de los recordatorios **de esta tarea** en minutos (p. ej. `[1440, 60]` = «1 día y 1 hora antes»). `null` = usa los ajustes generales (pantallas 20 y 35). Ver decisión D-04 |
| `hasLocalChanges` | boolean | `NUEVO` | `true` si el estudiante editó una tarea importada. Sirve para mostrar «Mis cambios» (26) sin pedir el historial de cada tarea |
| `linkedToMoodle` | boolean | `NUEVO` | `false` cuando la tarea se «Conservó» desde Revisión (sigue guardando su UID original, pero Moodle ya no la actualiza) |

`overdue` **no** es un campo: se calcula en el frontend a partir de `dueDate`, `dueTime`, `completed` y la zona horaria (§ 6.3).

### 2.2 `Subject` (materia) — `IMPLEMENTADO`

| Campo | Tipo | Estado | Reglas |
|---|---|---|---|
| `id` | string | `IMPLEMENTADO` | |
| `name` | string | `IMPLEMENTADO` | Obligatorio; único **sin distinguir mayúsculas** (`409` si se repite) |
| `color` | `"blue" \| "cyan" \| "indigo" \| "emerald" \| "purple" \| "rose" \| "amber" \| "sky"` | `IMPLEMENTADO` | Clave de color, no una clase CSS. Si no se envía, el backend elige una al azar. Las 8 claves coinciden con el diseño |
| `moodleCourseCode` | string \| null | `NUEVO` | Código del curso si la materia vino de Moodle (pantallas 25 y 27) |

Relación: una materia tiene muchas tareas. Una tarea tiene una materia o ninguna.

### 2.3 `User` (cuenta) — `NUEVO`

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `email` | string | Único sin distinguir mayúsculas; es el usuario para iniciar sesión |
| `name` | string | Para el saludo del Inicio («Hola, Leo») |
| `createdAt` | string ISO | |

El hash de la contraseña **nunca** sale de la API. La foto de perfil («Cambiar foto», 17) es `PENDIENTE`: requiere guardar archivos y no tiene contrato todavía (D-06).

### 2.4 `Settings` (ajustes de la cuenta) — `NUEVO`

Un objeto por cuenta, que nace con los valores por defecto. Lo justifican las pantallas 14, 17, 20, 28 y 32.

| Campo | Tipo | Defecto | Pantalla | Reglas |
|---|---|---|---|---|
| `syncOnOpen` | boolean | `true` | 14 | Sincronizar al abrir la app |
| `missingTaskMode` | `"keep" \| "autoDelete"` | `"keep"` | 14, 19 | Qué hacer con «Ya no está en Moodle» |
| `autoDeleteDays` | number \| null | `null` | 14 | Obligatorio y **≥ 3** si el modo es `"autoDelete"`. `null` en otro caso |
| `autoPriority` | boolean | `false` | 28 | Prioridad por cercanía: Alta si vence en 2 días o menos, Media hasta 7, Baja después |
| `defaultPriority` | Priority | `"medium"` | 28 | Se usa si `autoPriority` está apagado |
| `timeFormat` | `"24h" \| "12h"` | `"24h"` | 28 | Solo afecta a la presentación |
| `timezone` | string IANA | **propuesto**: `"America/Guayaquil"` | 17 | `PENDIENTE` D-03: tanto el campo como su valor por defecto son solo una propuesta y no se implementan hasta que se decida. Sirve para «vencida» y los recordatorios |
| `weekStartsOn` | `"monday" \| "sunday"` | `"monday"` | 17 | Calendario y selector de fecha |
| `university` | string | `""` | 17 | Texto libre («Ing. de Software · UG») |
| `notificationChannel` | `"inApp" \| "inAndOut"` | `"inApp"` | 20 | `"inAndOut"` queda guardado, pero los canales externos son `PENDIENTE` |
| `reminderOffsets` | number[] | `[1440, 60]` | 20 | Minutos antes del vencimiento. Varios permitidos |
| `reminderDelivery` | `{ "mode": "fixedTime", "time": "HH:MM" }` o `{ "mode": "window", "from": "HH:MM", "to": "HH:MM" }` | `{ "mode": "fixedTime", "time": "20:00" }` | 20 | Aplica a los avisos de días previos. Los de «1 hora antes» siempre llegan a su hora. En la ventana, `from < to` |
| `overdueDailyAlert` | boolean | `true` | 20 | Aviso diario a las 08:00 de las vencidas |
| `syncAlerts` | boolean | `true` | 20 | Avisar cuando Moodle sincroniza o hay algo que revisar |

El **tema y el acento** (pantalla 15) se guardan en el navegador (`localStorage`) y no forman parte de la API. `PENDIENTE` D-05 si Leo quiere que viajen entre dispositivos.

### 2.5 `MoodleConnection` (estado de la conexión) — `NUEVO`

Solo de lectura. **No contiene la URL.**

| Campo | Tipo | Reglas |
|---|---|---|
| `configured` | boolean | Hay URL guardada |
| `domain` | string \| null | Solo el dominio (`"aulavirtual.ug.edu.ec"`) |
| `lastSyncAt` | string ISO \| null | |
| `lastSyncEvents` | number \| null | Eventos leídos en la última sincronización correcta (pantalla 14: «24 eventos encontrados») |
| `lastError` | `{ "message": string, "at": string } \| null` | Último fallo (37). Se borra tras una sincronización correcta. Nunca incluye la URL |
| `reviewCount` | number | Elementos abiertos en Revisión: el contador del sidebar y de la pestaña |

### 2.6 `ReviewItem` (elemento de Revisión) — `NUEVO`

Sustituye al archivo de 2 días. Pantallas 22–25 y 38–40, reglas en `REQUISITOS.md` § v0.4 · 5.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `type` | `"missing" \| "duplicate" \| "changed" \| "subject" \| "returned"` | Ver la tabla de abajo |
| `taskId` | string \| null | Tarea afectada (`null` en `"subject"`) |
| `otherTaskId` | string \| null | Solo en `"duplicate"`: la otra tarea parecida |
| `subjectId` | string \| null | Solo en `"subject"` |
| `similarity` | number \| null | 0–100. En `"duplicate"` y en `"subject"` cuando hay materia parecida (pantalla 25: «se parece en un 91 %») |
| `changes` | `Array<{ "field": "title" \| "description" \| "dueDate" \| "dueTime" \| "subjectId", "before": string \| null, "after": string \| null }>` \| null | Solo en `"changed"`: qué cambió en Moodle |
| `createdAt` | string ISO | |
| `autoDeleteAt` | string ISO \| null | Solo en `"missing"` con el modo `"autoDelete"` (pantalla 38: «se borra mañana») |

| `type` | Subpestaña | Cuándo llega | Acciones (`action`) |
|---|---|---|---|
| `missing` | Ya no está en Moodle | Una tarea importada dejó de venir en el `.ics` (dentro de la ventana de fechas del calendario) | `keep` (Conservar: pasa a manual, sin vínculo, guarda el UID) · `discard` (Descartar: la borra y guarda la lápida) |
| `duplicate` | Posible duplicado | Similitud ≥ 80 % entre título y descripción | `keepBoth` · `keepOne` (con `keepTaskId`) |
| `changed` | Cambió en Moodle | Moodle cambió una tarea que el estudiante había editado o completado | `acceptMoodle` · `keepMine` |
| `subject` | Materias | Materia nueva de Moodle sin nombre, o parecida a una existente | `rename` (con `name`) · `merge` (con `intoSubjectId`) · `keepSeparate` |
| `returned` | (dentro de Ya no está, pantalla 39) | Reaparece el UID de una tarea conservada | `relink` (vincular de nuevo) · `keepSeparate` |

### 2.7 `TaskChange` («Mis cambios») — `NUEVO`

Pantalla 26. Historial de lo que el estudiante modificó en una tarea importada.

| Campo | Tipo |
|---|---|
| `id` | string |
| `field` | `"title" \| "description" \| "dueDate" \| "dueTime" \| "subjectId"` |
| `moodleValue` | string \| null (lo último que envió Moodle) |
| `myValue` | string \| null |
| `changedAt` | string ISO |

### 2.8 `Notification` — `NUEVO`

Pantallas 20 y 41.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `type` | `"reminder" \| "overdue" \| "sync" \| "review"` | Los nombres coinciden con el componente Notification del diseño. `PENDIENTE` confirmar la lista con la pantalla 41 |
| `title` | string | Texto listo para mostrar |
| `message` | string | |
| `taskId` | string \| null | Para abrir la tarea al tocarla |
| `readAt` | string ISO \| null | |
| `createdAt` | string ISO | |

---

## 3. Endpoints

Formato de cada endpoint: **Método ruta** — estado · roles. Debajo van los parámetros, el cuerpo, la respuesta, los errores y las reglas.
«Estudiante» significa que exige sesión desde el hito de autenticación. Hasta entonces, la ruta responde sin sesión y usa la cuenta por defecto.

### 3.1 Salud

**GET `/api/health`** — `IMPLEMENTADO` · público
→ `200 { "status": "ok", "timestamp": "2026-12-12T20:58:00.000Z" }`. El frontend lo usa para el estado «Sin conexión con el servidor» (pantalla 51).

### 3.2 Tareas

**GET `/api/tasks`** — `IMPLEMENTADO` · estudiante
- Query (todos opcionales, combinables con AND):
  - `subjectId=<id>` o `subjectId=none` (solo «Sin materia»).
  - `completed=true|false`.
  - `priority=low|medium|high`.
- → `200 Task[]`, ordenadas por `createdAt` descendente. **Excluye las archivadas** (v0.2).
- Errores: `400` si `priority` es inválida.
- Búsqueda, filtros Hoy / Próximas / Vencidas y orden: hoy los hace el **frontend** sobre la lista completa (§ 6.1).

**GET `/api/tasks/:id`** — `IMPLEMENTADO` → `200 Task` · `404`.

**POST `/api/tasks`** — `IMPLEMENTADO` · estudiante
```json
// Solo title es obligatorio (v0.4)
{ "title": "Informe de laboratorio", "description": "", "subjectId": null,
  "priority": "high", "dueDate": "2026-11-20", "dueTime": "23:59" }
```
- → `201 Task`, con `source: "manual"` y `completed: false`.
- Errores `400`:
  - título vacío;
  - materia inexistente;
  - `priority` fuera de la lista;
  - `dueDate` inválida;
  - `dueTime` inválida o sin fecha;
  - tipos incorrectos.
- `NUEVO`: si `settings.autoPriority` está activo y no se envía `priority`, el backend la calcula (Alta ≤ 2 días, Media ≤ 7, Baja después; sin fecha, `defaultPriority`).

**PUT `/api/tasks/:id`** — `IMPLEMENTADO` · estudiante
- Cuerpo: cualquier subconjunto de `title`, `description`, `subjectId`, `priority`, `dueDate`, `dueTime`, `completed`.
- Reglas:
  - Quitar la fecha (`null` o `""`) quita también la hora.
  - Poner una hora en una tarea sin fecha da `400`.
  - `subjectId: null` deja la tarea sin materia.
- → `200 Task` · `400` · `404`.
- `NUEVO`: si la tarea es de Moodle y cambia un campo de Moodle, el backend guarda un `TaskChange` y pone `hasLocalChanges: true`.

**PATCH `/api/tasks/:id/toggle`** — `IMPLEMENTADO` → `200 Task` (invierte `completed`) · `404`.

**DELETE `/api/tasks/:id`** — `IMPLEMENTADO` → `204` · `404`. Si era de Moodle, guarda una lápida (`dismissed_external_uids`) y no se vuelve a importar.

**PATCH `/api/tasks/reassign-subject`** — `IMPLEMENTADO`
- Cuerpo: `{ "fromSubjectId", "toSubjectId" }`.
- → `200 { "moved": number }`.
- Errores: `400` si son la misma materia, si el destino no existe o si falta un campo; `404` si el origen no existe.

**GET `/api/tasks/archived`** — `IMPLEMENTADO` (v0.2), se **retira** con Revisión (§ 5.2)
→ `200 Array<Task & { deletableAt, readyToDelete }>`.

**POST `/api/tasks/:id/confirm`** — `IMPLEMENTADO` (v0.2), se **retira** con Revisión
→ `200 Task` · `404` · `409` si no está archivada.

**GET `/api/tasks/:id/changes`** — `NUEVO` (26) → `200 TaskChange[]` (más reciente primero) · `404`.

**POST `/api/tasks/:id/revert`** — `NUEVO` (26: «Volver a mi versión»)
- Cuerpo opcional: `{ "changeId": string }`. Sin él, aplica la última versión del estudiante.
- → `200 Task` · `404` · `409` si la tarea no es de Moodle o no tiene cambios.
- Regla: la versión del estudiante se mantiene hasta que Moodle vuelva a cambiar esa tarea.

### 3.3 Materias

**GET `/api/subjects`** — `IMPLEMENTADO` → `200 Subject[]`.
**GET `/api/subjects/:id`** — `IMPLEMENTADO` → `200 Subject` · `404`.

**POST `/api/subjects`** — `IMPLEMENTADO`
- Cuerpo: `{ "name", "color"? }`.
- → `201 Subject`.
- Errores: `400` si el nombre está vacío o el color es inválido; `409` si el nombre está repetido.

**PUT `/api/subjects/:id`** — `IMPLEMENTADO`
- Cuerpo: `{ "name"?, "color"? }`.
- → `200 Subject` · `400` · `404` · `409`.

**DELETE `/api/subjects/:id`** — `IMPLEMENTADO` (opciones v0.4)

| Query | Efecto | Respuesta |
|---|---|---|
| (ninguna) | Sin tareas: la borra. Con tareas: no cambia nada | `204`, o `409` con el número de tareas |
| `tasks=merge&into=<id>` | Mueve las tareas a `<id>` y borra la materia (Fusionar) | `204` · `400` si `into` falta, no existe o es la misma |
| `tasks=unassign` | Deja las tareas «Sin materia» y borra la materia | `204` |
| otra | — | `400` |

- Reasignar tarea por tarea = `PUT /api/tasks/:id` y luego `DELETE` sin opción.
- `NUEVO` (27): si la materia tiene `moodleCourseCode`, la respuesta del `409` debe permitir a la ventana preguntar qué pasa en las próximas sincronizaciones. Propuesta: después de borrar, guardar la regla con `PUT /api/moodle/courses/:code` (§ 3.5).

### 3.4 Ajustes — `NUEVO`

**GET `/api/settings`** → `200 Settings`.

**PUT `/api/settings`**
- Cuerpo: cualquier subconjunto de `Settings`. Las pantallas de Configuración dicen «Se guarda automáticamente»: el frontend envía solo el campo que cambió.
- → `200 Settings`.
- Errores `400`:
  - `autoDeleteDays` < 3, o falta con `"autoDelete"`;
  - zona horaria desconocida;
  - `reminderOffsets` vacío o negativo;
  - ventana con `from ≥ to`;
  - hora con formato inválido.

### 3.5 Moodle

**GET `/api/moodle/status`**
- `IMPLEMENTADO` hoy: `200 { "configured": boolean, "mode": "sample" | "real" | null, "problem": string | null }`.
- `NUEVO`: pasa a devolver `MoodleConnection` (§ 2.5). `mode: "sample"` solo existe fuera de producción y puede mantenerse como campo extra.

**POST `/api/moodle/sync`**
- `IMPLEMENTADO`: `200 SyncSummary`.
```json
{ "processed": 24, "created": 3, "updated": 2, "skipped": 13, "dismissed": 1,
  "archived": 1, "restored": 0, "incomplete": 1, "subjectsCreated": 2 }
```
- `NUEVO`: añade `"review": { "missing": n, "duplicate": n, "changed": n, "subject": n, "returned": n }` y `"duplicatesDiscarded": n` (huella exacta). `archived` y `restored` se retiran con Revisión.
- Errores, nunca con la URL:
  - `503` sin configurar o con URL no permitida;
  - `504` si Moodle tarda demasiado;
  - `502` si Moodle no responde, responde con error, intenta redirigir a otro sitio, devuelve algo que no es un calendario o un calendario demasiado grande.
- Reglas:
  - Una descarga fallida o un calendario vacío **no** archiva ni borra nada.
  - La sincronización es idempotente.
  - `NUEVO`: dos sincronizaciones simultáneas de la misma cuenta no deben duplicar nada (`409` a la segunda, o se ignora, `PENDIENTE`).

**PUT `/api/moodle/connection`** — `NUEVO` (14, 21)
- Cuerpo: `{ "url": string }`.
- → `200 MoodleConnection`.
- Validación:
  - `https`;
  - la URL responde con un `.ics` válido, porque el backend la prueba antes de guardarla.
- Si no es válida: `400` con un mensaje que explica cómo obtener la correcta, y la URL anterior se conserva.
- La URL se guarda **cifrada** (clave solo en `.env`) y es de **solo escritura**.

**POST `/api/moodle/connection/test`** — `NUEVO` («Probar conexión»)
- Cuerpo opcional: `{ "url" }` para probar una URL antes de guardarla. Sin cuerpo, prueba la guardada.
- → `200 { "ok": true, "events": 24 }`, o los mismos errores `502`/`503`/`504` de la sincronización.

**DELETE `/api/moodle/connection`** — `NUEVO` → `204`. Borra la URL. Las tareas importadas se quedan.

**GET `/api/moodle/courses`** — `NUEVO` (25, 27)
- → `200 Array<{ "code": string, "subjectId": string | null, "policy": "assign" | "recreate" }>`.
- Sustituye a `MOODLE_COURSE_NAMES` del `.env`: los nombres por curso pasan a la BD, por cuenta.

**PUT `/api/moodle/courses/:code`** — `NUEVO`
- Cuerpo: `{ "subjectId": string | null, "policy": "assign" | "recreate" }`.
- → `200`.
- `assign` = las tareas de ese curso llegan a `subjectId` (o «Sin materia»); `recreate` = la materia se vuelve a crear al importar.
- `PENDIENTE` D-07: si es preferible exponerlo solo a través de las acciones de Revisión y del borrado de materias.

### 3.6 Revisión — `NUEVO`

**GET `/api/review`**
- Query: `type=missing|duplicate|changed|subject|returned` (opcional).
- → `200 ReviewItem[]` abiertos, más antiguos primero.

**POST `/api/review/:id/resolve`**
- Cuerpo: `{ "action": string, ...datos }`, según la tabla de § 2.6:
```json
{ "action": "keepOne", "keepTaskId": "…" }
{ "action": "rename", "name": "Sistemas operativos" }
{ "action": "merge", "intoSubjectId": "…" }
```
- → `200 { "resolved": ReviewItem, "task": Task | null }`.
- Errores:
  - `400` si la acción no vale para ese `type` o faltan datos;
  - `404`;
  - `409` si ya está resuelto.
- Los duplicados, los cambios y las materias **nunca** se resuelven solos. Solo `missing` puede borrarse automáticamente (`autoDeleteAt`), y entonces se guarda la lápida.

El contador viene en `MoodleConnection.reviewCount`. Si hace falta por subpestaña, `GET /api/review` lo da agrupando por `type` (§ 6.1).

### 3.7 Notificaciones — `NUEVO`

**GET `/api/notifications`**
- Query: `unread=true` (opcional).
- → `200 { "items": Notification[], "unreadCount": number }`, más recientes primero.
- `PENDIENTE`: límite (por ejemplo, las últimas 50).

**PATCH `/api/notifications/:id/read`** → `200 Notification` · `404`.
**POST `/api/notifications/read-all`** → `200 { "updated": number }`.

Generación: recordatorios según `Settings` y `Task.reminders`, vencidas a las 08:00 y avisos de sincronización o revisión. Dentro de la app, el frontend consulta al abrir y periódicamente (§ 6.5).

### 3.8 Cuentas y sesión — `NUEVO` (hito de autenticación)

| Método y ruta | Cuerpo | Respuesta | Errores |
|---|---|---|---|
| `POST /api/auth/register` | `{ "name", "email", "password" }` | `201 User` y abre sesión | `400` (contraseña de menos de 8 caracteres, `PENDIENTE` confirmar; correo inválido) · `409` correo ya registrado |
| `POST /api/auth/login` | `{ "email", "password" }` | `200 User` y abre sesión | `401` con un mensaje genérico («Correo o contraseña incorrectos», 29) · `429` `PENDIENTE` |
| `POST /api/auth/logout` | — | `204` | — |
| `GET /api/auth/me` | — | `200 User` | `401` sin sesión |
| `PUT /api/auth/me` | `{ "name"?, "email"? }` | `200 User` | `400` · `409` correo usado |
| `PUT /api/auth/password` | `{ "currentPassword", "newPassword" }` | `204` | `400` · `401` contraseña actual incorrecta |
| `GET /api/account/export` | — | `200` JSON con `{ tasks, subjects, settings }` **sin** la URL de Moodle | — |
| `DELETE /api/account/data` | `{ "password" }` (`DELETE` con cuerpo; `PENDIENTE` D-08: o `POST /api/account/delete-data`) | `204`. Borra **solo** los datos de esa cuenta y cierra la sesión | `401` contraseña incorrecta (pantalla 18, estado Error) |

---

## 4. Integración frontend-backend (pantallas → endpoints)

| Pantallas de Figma | Vista | Endpoints |
|---|---|---|
| 01, 53 | Inicio (dashboard) | `GET /tasks`, `GET /subjects`, `GET /auth/me` (saludo). Métricas y «Por materia» se calculan en el frontend |
| 02, 03, 13, 08, 09, 34 | Tareas: Tablero, Lista, Calendario y móvil | `GET /tasks` (`?subjectId=none` para «Sin materia»), `PATCH /tasks/:id/toggle`, `PUT /tasks/:id` (arrastrar en Kanban) |
| 04, 33, 44, 46 | Nueva tarea | `POST /tasks`, `GET /subjects` |
| 10, 11, 35 | Edición, día y hora, recordatorio | `PUT /tasks/:id` (incluye `reminders`, `NUEVO`), `DELETE /tasks/:id` |
| 12 | Elegir o crear materia | `GET /subjects`, `POST /subjects` |
| 26 | Mis cambios | `GET /tasks/:id/changes`, `POST /tasks/:id/revert` |
| 16, 27 | Configuración → Materias; borrar con tareas | `GET/POST/PUT /subjects`, `DELETE /subjects/:id[?tasks=…]`, `PUT /moodle/courses/:code` |
| 07, 36, 37, 42, 45 | Moodle → Resumen | `GET /moodle/status`, `POST /moodle/sync` |
| 22–25, 38–40, 43, 47 | Moodle → Revisión | `GET /review[?type=]`, `POST /review/:id/resolve` |
| 14, 19, 21 | Configuración → Sincronización | `PUT/POST/DELETE /moodle/connection…`, `GET/PUT /settings` |
| 15 | Configuración → Tema | Ninguno (`localStorage`) |
| 20 | Configuración → Notificaciones | `GET/PUT /settings` |
| 28 | Configuración → General | `GET/PUT /settings` |
| 17, 32 | Perfil, seguridad y sesión | `GET/PUT /auth/me`, `GET/PUT /settings`, `PUT /auth/password`, `POST /auth/logout`, `GET /account/export` |
| 18 | Borrar todos mis datos | `DELETE /account/data` |
| 29, 30, 31 | Iniciar sesión, crear cuenta, sesión expirada | `POST /auth/login`, `POST /auth/register`; cualquier `401` abre la 31 |
| 41 | Centro de notificaciones | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| 48–51 | Vacío, sin resultados, cargando y sin conexión | `GET /tasks`, `GET /health`. No necesitan endpoints nuevos |
| 05, 06 | Documentos y asistente IA | `PENDIENTE`: sin contrato (hitos 11 y 12) |

---

## 5. Estados y transiciones

### 5.1 Tarea

```
pendiente ──toggle──▶ completada ──toggle──▶ pendiente
```
- **Vencida** es un estado derivado, no se guarda: pendiente y con `dueDate` (+ `dueTime` o fin del día) anterior a «ahora» en la zona horaria del estudiante.
- Moodle **nunca** cambia `completed`. Si Moodle cambia una completada, la tarea sigue completada y se crea un `ReviewItem` de tipo `changed` (`NUEVO`).
- Origen:
  - `manual` ↔ `moodle` no cambia por edición.
  - «Conservar» (`missing` → `keep`) deja `source: "moodle"`, `linkedToMoodle: false` y conserva `externalUid`.
  - `PENDIENTE` D-09: si pasa a `source: "manual"`. Hoy el `CHECK` de la BD exige `externalUid` NULL en las manuales, así que guardar el UID original obligaría a cambiar ese `CHECK` o a guardarlo aparte.

### 5.2 Transición del archivo v0.2 a Revisión v0.4
1. Mientras exista el archivo (`archivedAt`), `GET /tasks` excluye las archivadas.
2. Al implementar Revisión, cada tarea con `archivedAt` no nulo se convierte en un `ReviewItem` `missing`, y `archivedAt` y `confirmedAt` dejan de usarse (`confirmedAt` equivale a «Conservar»).
3. `GET /tasks/archived` y `POST /tasks/:id/confirm` se retiran **en el mismo PR** en que el frontend deja de usarlos. Debe coordinarse por `CHANGE_PROPOSALS.md`.

### 5.3 Elemento de Revisión
`abierto` → `resuelto` (con `action`) | `borrado automáticamente` (solo `missing`, al llegar `autoDeleteAt`).
Un elemento resuelto no vuelve a abrirse. Si la situación se repite, se crea uno nuevo.

### 5.4 Conexión con Moodle
`sin configurar` → (PUT válida) → `conectada` → (fallo de sincronización) → `con error` → (sincronización correcta) → `conectada`. Desde cualquier estado, DELETE lleva a `sin configurar`.

### 5.5 Sesión
`sin sesión` → login/registro → `activa` → 7 días sin actividad → `expirada` (`401`) → login → `activa`. Logout lleva a `sin sesión`.

---

## 6. Consideraciones adicionales

### 6.1 Paginación, filtros y orden
- Hoy **no hay paginación** (`IMPLEMENTADO`): `GET /tasks` devuelve todas y el frontend filtra (Hoy, Próximas, Vencidas, Completadas), busca y ordena (fecha, prioridad, creación, título).
- Con el volumen esperado (cientos de tareas por estudiante) basta. `PENDIENTE` P-02: paginar con `?limit=&cursor=` si una cuenta supera unas 1000 tareas.
- Orden por vencimiento: `dueDate` y después `dueTime`; sin hora va al final del día y sin fecha, al final.

### 6.2 Fechas y horas
- `dueDate` y `dueTime` son **locales**, sin zona: «23:59 del 20» significa lo mismo para el estudiante esté donde esté. Ver `PLAN-REDISENO.md` § 4.
- Los instantes (`createdAt`, `lastSyncAt`, `readAt`) van en UTC (ISO 8601). El frontend los muestra en la zona del estudiante.

### 6.3 Zona horaria — `PENDIENTE` D-03
- **Hoy (`IMPLEMENTADO`):** la API no guarda ni usa ninguna zona horaria. `dueDate` y `dueTime` se guardan tal cual y el frontend calcula «vencida» con el reloj y la zona del navegador.
- **Propuesta (sin aprobar):** `settings.timezone`, con `America/Guayaquil` como valor por defecto **propuesto**. Ese valor sale del texto de ejemplo de la pantalla 17 y del contexto del propietario; no es una decisión tomada. Los recordatorios del backend la necesitarían para saber cuándo vence una tarea.
- Mientras D-03 siga pendiente, ningún agente implementa el campo ni cálculos de zona en el backend.

### 6.4 Archivos
No hay archivos en el alcance de este contrato. La foto de perfil y los PDF de Documentos son `PENDIENTE` (hitos 11 y D-06). El `.ics` de Moodle no trae adjuntos. Los enlaces de la descripción se muestran como enlaces clicables en el frontend.

### 6.5 Carga de información
- **Al abrir la app:**
  1. `GET /auth/me` (`401` lleva a la pantalla 29).
  2. En paralelo: `GET /tasks`, `GET /subjects`, `GET /settings`, `GET /moodle/status` y `GET /notifications?unread=true`.
  3. Si `syncOnOpen` y `configured`, `POST /moodle/sync` en segundo plano.
- **Estados:** mientras carga, esqueletos (50). Si falla la red o la API, «Sin conexión» con los últimos datos y las escrituras desactivadas (51). Tras 10 s sin respuesta se muestra el error.
- **Notificaciones:** consulta al abrir y cada 5 minutos con la app visible (`PENDIENTE` el intervalo). No hay WebSocket.

### 6.6 Seguridad
- La URL de Moodle no aparece nunca en respuestas, logs ni errores.
- Los mensajes de inicio de sesión no revelan si el correo existe.
- El aislamiento por cuenta se prueba con un test de «una cuenta no ve los datos de otra» (`404`).
- Las cookies son `httpOnly`. Si hay cookies entre orígenes, se valida el `Origin` en las escrituras.

---

## 7. Dependencias: qué **no** implementar todavía

Ningún agente implementa lo que depende de una decisión pendiente, ni cambia este contrato por su cuenta. Las decisiones se toman en `CHANGE_PROPOSALS.md` y solo las aprueba Leo (propietario del proyecto). Si una tarea las necesita, el agente lo dice y continúa con lo que no depende de ellas.

| Decisión pendiente | Bloquea (no implementar hasta decidir) | Se puede avanzar sin ella |
|---|---|---|
| D-01 Instrucciones de agentes en `CLAUDE.md` y `README.md` | — (ver su estado en `CHANGE_PROPOSALS.md`) | Todo |
| D-02 Mecanismo de sesión | Inicio de sesión, registro, `401` reales, `/api/auth/*` | Pantallas 29–32 con datos simulados; hito «Preparar cuentas» (`user_id` y cuenta por defecto) |
| D-03 Zona horaria | Campo `settings.timezone`, recordatorios del servidor y aviso diario de vencidas | Hora de entrega (ya implementada) y cálculo de «vencida» en el navegador |
| D-04 Recordatorios por tarea | Campo `Task.reminders` y selector de la pantalla 35 | Recordatorios generales de `Settings` (si se aprueban) |
| D-05 Tema en la cuenta o en el navegador | Campos `theme` y `accent` en `Settings` | Tema y acento en `localStorage` (frontend) |
| D-06 Foto de perfil | Subida de imágenes | Avatar con iniciales |
| D-07 Endpoint de cursos | `GET/PUT /api/moodle/courses` y la segunda pregunta de la pantalla 27 | Fusionar o dejar sin materia (ya implementado) |
| D-08 Método para borrar mis datos | Endpoint de borrado de la cuenta | Exportar mis datos |
| D-09 Tarea «Conservada» | Acción `keep` de Revisión y `Task.linkedToMoodle` | Resto de Revisión |
| P-01 Errores con `field` | Marcar el campo exacto con datos del servidor | Validación en el formulario y aviso general con `error` |
| P-02 Paginación | Parámetros `limit` y `cursor` | Todo (no se pagina) |
