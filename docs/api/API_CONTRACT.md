# Contrato de la API — StudyFlow

> Contrato entre el **frontend** (Claude) y el **backend** (Antigravity). Ningún agente lo modifica por su cuenta: los cambios siguen el protocolo de [`AGENT_RULES.md`](../colaboracion/AGENT_RULES.md) y quedan registrados en [`CHANGE_PROPOSALS.md`](../colaboracion/CHANGE_PROPOSALS.md).
>
> Etiquetas: `IMPLEMENTADO` (existe en el código de `develop` y está cubierto por pruebas), `NUEVO` (lo pide el rediseño, está acordado y aún no existe), `PENDIENTE` (detalle todavía sin definir), `POR VERIFICAR`.
>
> **Estado de aprobación.** Lo marcado `IMPLEMENTADO` describe el comportamiento actual de la API. El 2026-12-12 Leo (propietario del proyecto) aprobó las decisiones D-02 a D-09, P-01 y P-02 y pidió alinear el contrato con las pantallas de Figma (CP-001), todo en [`CHANGE_PROPOSALS.md`](../colaboracion/CHANGE_PROPOSALS.md). Lo marcado `NUEVO` es la forma acordada: cada agente la implementa en el hito que le toca ([`PLAN-REDISENO.md`](../producto/PLAN-REDISENO.md) § 4), y Leo confirma el alcance al empezar cada hito. Lo marcado `PENDIENTE` es un detalle sin definir que **no se implementa** hasta definirlo (ver § 7).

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
| `400` | Datos inválidos (`ValidationError`). También, `IMPLEMENTADO` (CP-003): un parámetro de consulta que la ruta no admite, repetido, con forma de objeto o con un valor fuera de lo esperado |
| `401` | `NUEVO`: sin sesión o sesión expirada (pantalla 31) |
| `404` | No existe, o pertenece a otra cuenta (`NUEVO`: nunca `403`, para no revelar que existe) |
| `409` | Conflicto con datos existentes (`ConflictError`). `IMPLEMENTADO` (hito 4): también `POST /moodle/sync` mientras ya hay otra sincronización de la misma cuenta en curso («Ya hay una sincronización en curso…»); el frontend debe mostrar el mensaje y no reintentar de inmediato |
| `413` | `IMPLEMENTADO`: cuerpo de más de 100 kB. Antes respondía `500` |
| `429` | `IMPLEMENTADO`: demasiadas descargas de Moodle (más de 10 por cuenta y minuto entre guardar, probar y sincronizar), con cabecera `Retry-After` en segundos. `NUEVO`, `PENDIENTE`: demasiados intentos de inicio de sesión |
| `500` | Error inesperado. El mensaje es genérico y el detalle va solo al log del servidor |
| `502` / `503` / `504` | Fallos de Moodle o de configuración (ver § 3.5) |

```json
// POST /api/tasks con { "title": "  " } → 400
{ "error": "El título de la tarea es obligatorio y no puede estar vacío." }
```

`NUEVO` (P-01, aprobado): el cuerpo de error admite `code` (p. ej. `"VALIDATION"`, `"CONFLICT"`) y `field` opcionales, con el nombre del campo de la API, para marcar el error junto al campo (pantallas 16, 29, 30 y 33). `error` se mantiene siempre. Si no viene `field`, el frontend muestra `error` como aviso general.
```json
// POST /api/subjects con un nombre repetido → 409 (pantalla 16)
{ "error": "Ya existe «Redes» (no distingue mayúsculas).", "code": "CONFLICT", "field": "name" }
```

#### Campos desconocidos en el cuerpo — `IMPLEMENTADO` (CP-009, aprobado por Leo el 2026-12-15)
Si un `POST`/`PUT` trae un campo que la API no conoce (p. ej. `dueDat` por una errata), el servidor **no falla**: ignora ese campo, procesa el resto y añade a la respuesta la cabecera
```
X-Ignored-Fields: dueDat, isAdmin
```
(nombres separados por coma; máximo 20, luego `...`; solo caracteres seguros). En objetos anidados conocidos, el nombre se expresa como ruta, por ejemplo `reminderDelivery.extra`. Sin campos de más no hay cabecera. El navegador puede leerla (CORS la expone). Aplica a tareas, materias, ajustes, `PUT /moodle/connection`, `PUT /moodle/courses/:code` y `POST /review/:id/resolve`. **Es opcional para el frontend:** puede mostrar un aviso («se ignoró `dueDat`») o no hacer nada; ningún cliente actual deja de funcionar. Un error de validación real sigue siendo `400`. Con `REJECT_UNKNOWN_FIELDS=true`, también se rechazan con `400` los campos desconocidos anidados.

### 1.6 Autenticación
- **Hoy (`IMPLEMENTADO`):** no hay autenticación. Todos los endpoints son públicos y los datos pertenecen a un usuario implícito.
- **Objetivo (`NUEVO`, hito de cuentas).** Cada punto indica de dónde sale:
  - Correo y contraseña, guardada con hash bcrypt (decidido en `REQUISITOS.md` § v0.4 · 1).
  - Sesión en una **cookie `httpOnly`** (decidido en `REQUISITOS.md` § v0.4 · 1). Propuesta de este contrato: `SameSite=Lax` y `Secure` en producción. El frontend no guarda tokens en `localStorage`.
  - La sesión **expira tras 7 días sin actividad** (pantalla 32; aprobado con D-02). La primera petición con la sesión caducada responde `401` y el frontend muestra el diálogo «Sesión expirada» (31).
  - Para que el navegador envíe la cookie, el frontend usa `credentials: 'include'`. Si frontend y API no comparten origen, CORS debe permitir credenciales.
- `NUEVO` (D-02, aprobado): **tabla de sesiones en PostgreSQL**. La cookie lleva solo un identificador aleatorio. «Cerrar sesión» borra la fila, cada petición renueva la última actividad y una sesión con más de 7 días sin actividad responde `401`.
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
| `title` | string | `IMPLEMENTADO` | Obligatorio; se recorta; no vacío; **máximo 250 caracteres** tras recortar (`400` con `field: "title"`; decisión de Leo, 2026-12-14). Las importadas de Moodle con un título más largo se recortan con «…» |
| `description` | string | `IMPLEMENTADO` | `""` si no hay. Nunca `null`. En las importadas trae el enlace al aula virtual. **Máximo 3 000 caracteres** (Q-05) al crear a mano o al editar `description` (`400` con `field: "description"`); **nunca se trunca ni rechaza al importar de Moodle**, y editar otro campo de una tarea que ya supera 3 000 no falla |
| `subjectId` | string \| null | `IMPLEMENTADO` | `null` = «Sin materia». Si viene, la materia debe existir |
| `priority` | `"low" \| "medium" \| "high"` | `IMPLEMENTADO` | Por defecto `"medium"`. Prioridad automática por cercanía: § 3.4 |
| `dueDate` | string \| null | `IMPLEMENTADO` | `"AAAA-MM-DD"`, fecha real (rechaza el 31 de febrero) |
| `dueTime` | string \| null | `IMPLEMENTADO` | `"HH:MM"`, de 00:00 a 23:59. Exige `dueDate` (también hay un `CHECK` en la BD). Sin hora, vence al final del día. **Desde CP-007 las tareas de Moodle traen hora** cuando el calendario la manda (§ 6.3); un evento de día completo viene sin hora |
| `completed` | boolean | `IMPLEMENTADO` | Lo decide el estudiante; Moodle nunca lo cambia |
| `source` | `"manual" \| "moodle"` | `IMPLEMENTADO` | `"manual"` va siempre con `externalUid: null`. Las de Moodle lo tienen |
| `externalUid` | string \| null | `IMPLEMENTADO` | UID del evento iCal; único |
| ~~`archivedAt`~~ | — | **RETIRADO** (CP-006 paso B, 2026-12-16) | El archivo de 2 días ya no existe: el campo **no viene** en la tarea. Lo que antes se archivaba es un aviso `missing` de Revisión (§ 2.6). La columna `tasks.archived_at` sigue en la BD sin uso (borrarla pide una migración destructiva, propuesta aparte) |
| `confirmedAt` | string \| null | `IMPLEMENTADO` | Cuándo la **conservaste** (`keep` en Revisión = `keptAt` del aviso `returned`). `null` salvo en tareas conservadas. Ya **no** significa «confirmada del archivo» |
| `createdAt`, `updatedAt` | string ISO | `IMPLEMENTADO` | Los pone el backend |
| `reminders` | number[] \| null | `IMPLEMENTADO` (D-04, CP-010) | Antelación de los recordatorios **de esta tarea** en minutos (p. ej. `[1440, 60]` = «1 día y 1 hora antes»). `null` = usa los ajustes generales; `[]` = sin recordatorio. Enteros positivos, **hasta 262 800 min (6 meses)** y máximo 10 valores; si no, `400` con `field: "reminders"` |
| `reminderAt` | string ISO \| null | `IMPLEMENTADO` (CP-010) | Día y hora exactos del aviso («Personalizado…»). **Manda sobre `reminders`.** Se envía **con zona** (`Z` o `±HH:MM`; sin zona → `400`) y se devuelve en UTC. No puede ser anterior a `createdAt` ni posterior a la fecha límite (`dueDate` + `dueTime`, o `23:59`, **en `Settings.timezone`**) → `400` con `field: "reminderAt"`. Sin `dueDate`: `createdAt <= reminderAt <= createdAt + 6 meses`. Se elimina con la tarea |
| `completedAt` | string ISO \| null | `IMPLEMENTADO` (CP-011) | Cuándo se completó (`null` si está pendiente). **24 h después** la tarea se borra sola (job cada hora); si es de Moodle queda su lápida. Desmarcarla antes la devuelve a pendientes |
| `hasLocalChanges` | boolean | `IMPLEMENTADO` (hito 5, CP-008) | `true` si la tarea **importada** tiene historial en «Mis cambios» (el estudiante la editó, o Moodle pisó su versión). Siempre `false` en las manuales. Viene en `GET /tasks`, `GET /tasks/:id`, `POST`, `PUT`, `PATCH toggle`, `POST /tasks/:id/revert` y en la `task` de `POST /review/:id/resolve` |
| `linkedToMoodle` | boolean | `IMPLEMENTADO` (D-09, hito 4) | `true` en las importadas. `false` cuando la tarea se «Conservó» desde Revisión: sigue con `source: "moodle"` y su `externalUid`, pero Moodle ya no la actualiza. En las manuales, `false` |
| `moodleUpdatedAt` | string ISO \| null | `IMPLEMENTADO` (CP-001, hito 4) | Última vez que una sincronización cambió esta tarea. La edición muestra «Actualizada por Moodle hoy 18:40» (10, 26). `null` en las manuales |
| `externalUrl` | string \| null | `IMPLEMENTADO` (CP-001, hito 4), origen **VERIFICADO** con un `.ics` real (2026-12-17) | Enlace a la actividad en el aula virtual, para el botón «Abrir en Moodle» (10, 26). El backend lo toma de la propiedad `URL` del evento iCal o, si no viene, del enlace de la descripción. Si no hay, `null` y el botón no se muestra. **Verificado con el calendario real:** Moodle **no manda la propiedad `URL`** en ningún evento; el enlace solo aparece en la descripción de algunos (2 de 18), así que **«Abrir en Moodle» solo estará disponible en esas tareas** |

`overdue` **no** es un campo: se calcula en el frontend a partir de `dueDate`, `dueTime`, `completed` y la zona horaria (§ 6.3).

### 2.2 `Subject` (materia) — `IMPLEMENTADO`

| Campo | Tipo | Estado | Reglas |
|---|---|---|---|
| `id` | string | `IMPLEMENTADO` | |
| `name` | string | `IMPLEMENTADO` | Obligatorio; único **sin distinguir mayúsculas** (`409` si se repite) |
| `color` | `"blue" \| "cyan" \| "indigo" \| "emerald" \| "purple" \| "rose" \| "amber" \| "sky"` | `IMPLEMENTADO` | Clave de color, no una clase CSS. Si no se envía, el backend elige una al azar. Las 8 claves coinciden con el diseño |
| `moodleCourseCode` | string \| null | `IMPLEMENTADO` (hito 4) | Código del curso si la materia vino de Moodle (pantallas 25 y 27). **Solo lectura**: lo pone la sincronización; `POST`/`PUT /subjects` lo ignoran. La ventana de borrar (27) lo usa para saber si preguntar «¿qué pasa en las próximas sincronizaciones?» |

Relación: una materia tiene muchas tareas. Una tarea tiene una materia o ninguna.

### 2.3 `User` (cuenta) — `NUEVO`

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `email` | string | Único sin distinguir mayúsculas; es el usuario para iniciar sesión |
| `name` | string | Para el saludo del Inicio («Hola, Leo») |
| `createdAt` | string ISO | |
| `passwordChangedAt` | string ISO | `NUEVO` (CP-001). Pantalla 32: «Cambiada hace 3 meses». Al registrarse, igual a `createdAt` |

El hash de la contraseña **nunca** sale de la API. La foto de perfil («Cambiar foto», 17) queda **aplazada** hasta el hito de Documentos (D-06, aprobado): el frontend muestra las iniciales (Avatar) y «Cambiar foto» como «Próximamente». El idioma del perfil es siempre «Español» y no es un campo.

### 2.4 `Settings` (ajustes de la cuenta) — `IMPLEMENTADO` (CP-002)

Un objeto por cuenta, que nace con los valores por defecto. Lo justifican las pantallas 14, 17, 20, 28 y 32.

| Campo | Tipo | Defecto | Pantalla | Reglas |
|---|---|---|---|---|
| `syncOnOpen` | boolean | `true` | 14 | Sincronizar al abrir la app |
| `missingTaskMode` | `"keep" \| "autoDelete"` | `"keep"` | 14, 19 | Qué hacer con «Ya no está en Moodle» |
| `autoDeleteDays` | number \| null | `null` | 14 | Obligatorio y **≥ 3** si el modo es `"autoDelete"`. `null` en otro caso |
| `autoPriority` | boolean | `false` | 28 | Prioridad por cercanía: Alta si vence en 2 días o menos, Media hasta 7, Baja después |
| `defaultPriority` | Priority | `"medium"` | 28 | Se usa si `autoPriority` está apagado |
| `timeFormat` | `"24h" \| "12h"` | `"24h"` | 28 | Solo afecta a la presentación |
| `timezone` | string IANA | `"America/Guayaquil"` | 11, 17 | D-03, aprobado. Sirve para «vencida» y los recordatorios. El selector de hora (11) la muestra: «America/Guayaquil (UTC−5)» |
| `weekStartsOn` | `"monday" \| "sunday"` | `"monday"` | 17 | Calendario y selector de fecha |
| `university` | string | `""` | 17 | Texto libre («Ing. de Software · UG») |
| `notificationChannel` | `"inApp" \| "inAndOut"` | `"inApp"` | 20 | `"inAndOut"` queda guardado, pero los canales externos son `PENDIENTE` |
| `reminderOffsets` | number[] | `[1440, 60]` | 20 | Minutos antes del vencimiento. Varios permitidos |
| `reminderDelivery` | `{ "mode": "fixedTime", "time": "HH:MM" }` o `{ "mode": "window", "from": "HH:MM", "to": "HH:MM" }` | `{ "mode": "fixedTime", "time": "20:00" }` | 20 | Aplica a los avisos de días previos. Los de «1 hora antes» siempre llegan a su hora. En la ventana, `from < to` |
| `overdueDailyAlert` | boolean | `true` | 20 | Aviso diario a las 08:00 de las vencidas |
| `syncAlerts` | boolean | `true` | 20 | Avisar cuando Moodle sincroniza o hay algo que revisar |

El **tema y el acento** (pantalla 15) se guardan en el navegador (`localStorage`) y no forman parte de la API (D-05, aprobado).

La materia por defecto de una tarea nueva (pantalla 28) es siempre «Sin materia» (`subjectId: null`); no es un ajuste.

### 2.5 `MoodleConnection` (estado de la conexión) — `IMPLEMENTADO` (CP-002)

Solo de lectura. **No contiene la URL.** Se lee únicamente con `GET /api/moodle/status` (§ 3.5): no existe ningún endpoint que devuelva la URL guardada.

| Campo | Tipo | Reglas |
|---|---|---|
| `configured` | boolean | Hay URL guardada |
| `domain` | string \| null | Solo el dominio (`"aulavirtual.ug.edu.ec"`) |
| `lastSyncAt` | string ISO \| null | Última sincronización **correcta** (07: «Última sincronización: hoy, 15:58»; 37: «Última sincronización correcta: ayer 21:10») |
| `lastSyncEvents` | number \| null | Eventos leídos en la última sincronización correcta (pantalla 14: «24 eventos encontrados») |
| `lastError` | `{ "message": string, "at": string } \| null` | Último fallo (37). Se borra tras una sincronización correcta. Nunca incluye la URL |
| `lastSyncSummary` | `SyncSummary` \| null | `IMPLEMENTADO` (CP-001). El resumen de la última sincronización correcta (§ 3.5), guardado para que la pantalla 07 muestre Nuevas, Actualizadas, Sin cambios y Duplicados descartados al abrirla, sin volver a sincronizar |
| `reviewCount` | number | Elementos abiertos en Revisión: el contador del sidebar y de la pestaña. `IMPLEMENTADO` (hito 4). |
| `reviewCounts` | `{ "missing": n, "duplicate": n, "changed": n, "subject": n }` | `IMPLEMENTADO` (CP-001, hito 4). Contador de cada subpestaña (22: «Ya no está en Moodle 2», «Posible duplicado 1»…). Los `returned` cuentan en `missing`, porque se muestran en esa subpestaña |

### 2.6 `ReviewItem` (elemento de Revisión) — `IMPLEMENTADO` (hito 4), los cinco tipos

> **Estado hito 4 (2026-12-14):** funcionan los cinco tipos (`missing`, `duplicate`, `changed`, `returned` y `subject`). En `subject`: `courseCode`, `similarSubjectId` + `similarity` (si se parece a otra materia) e `importedTaskCount` (se calcula al leer). Una materia nueva de Moodle genera aviso si su nombre es solo un **código** («03110107_0311714»: sin espacios, con algún número) o se parece ≥ 80 % a otra; si el calendario ya trae un nombre («Bases de Datos») o `MOODLE_COURSE_NAMES` lo da, no hay nada que preguntar.

Sustituye al archivo de 2 días. Pantallas 22–25 y 38–40, reglas en `REQUISITOS.md` § v0.4 · 5.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `type` | `"missing" \| "duplicate" \| "changed" \| "subject" \| "returned"` | Ver la tabla de abajo |
| `taskId` | string \| null | Tarea afectada (`null` en `"subject"`) |
| `otherTaskId` | string \| null | Solo en `"duplicate"`: la otra tarea parecida |
| `subjectId` | string \| null | Solo en `"subject"`: la materia creada desde Moodle |
| `similarSubjectId` | string \| null | `IMPLEMENTADO` (CP-001). Solo en `"subject"`: la materia existente que se le parece, destino de «Fusionar en «Redes»» (25) |
| `courseCode` | string \| null | `IMPLEMENTADO` (CP-001). Solo en `"subject"`: «Código del curso: 03110287_0311714» (25) |
| `importedTaskCount` | number \| null | `IMPLEMENTADO` (CP-001). Solo en `"subject"`: «4 tareas importadas» (25) |
| `similarity` | number \| null | 0–100. En `"duplicate"` («86 % parecidas», 23) y en `"subject"` cuando hay materia parecida («se parece en un 91 %», 25) |
| `changes` | `Array<{ "field": "title" \| "description" \| "dueDate" \| "dueTime" \| "subjectId", "before": string \| null, "after": string \| null }>` \| null | Solo en `"changed"`. `before` = **tu versión actual** de la tarea; `after` = lo que Moodle envió ahora. Si Moodle vuelve a cambiar la misma tarea con el aviso abierto, se **actualiza** ese aviso (no se crea otro). **Solo se listan los campos que Moodle cambió** desde su última copia y que difieren de tu versión: si editaste el título y Moodle solo movió la fecha, el título no aparece (y «Aceptar lo de Moodle» no lo revierte). Desde CP-007 puede aparecer `dueTime`. Si Moodle empieza a mandar la hora de una tarea que siempre vino sin hora (mismo día), la hora se completa **sin aviso** |
| `createdAt` | string ISO | Cuándo se detectó (22: «ya no está desde hoy 15:58»; 39: «volvió a Moodle hoy») |
| `keptAt` | string ISO \| null | `NUEVO` (CP-001). Solo en `"returned"`: cuándo se conservó la tarea (39: «la conservaste el 8 dic») |
| `autoDeleteAt` | string ISO \| null | Solo en `"missing"` con el modo `"autoDelete"` (pantalla 38: «se borra mañana») |

| `type` | Subpestaña | Cuándo llega | Acciones (`action`) |
|---|---|---|---|
| `missing` | Ya no está en Moodle | Una tarea importada dejó de venir en el `.ics` (dentro de la ventana de fechas del calendario) | `keep` (Conservar: queda con `linkedToMoodle: false` y guarda el UID, D-09) · `discard` (Descartar: la borra y guarda la lápida) |
| `duplicate` | Posible duplicado | Similitud ≥ 80 % entre título y descripción | `keepBoth` («Mantener ambas») · `keepOne` con `keepTaskId` («Quedarme con la mía» o «Quedarme con la de Moodle») |
| `changed` | Cambió en Moodle | Moodle cambió una tarea que el estudiante había editado o completado | `acceptMoodle` («Aceptar lo de Moodle») · `keepMine` («Volver a mi versión») |
| `subject` | Materias | Materia nueva de Moodle sin nombre, o parecida a una existente | `rename` con `name` («Guardar nombre») · `merge` con `intoSubjectId` («Fusionar en…») · `keepSeparate` («Mantener separadas») |
| `returned` | (dentro de Ya no está, pantalla 39) | Reaparece el UID de una tarea conservada | `relink` («Vincular con Moodle») · `keepSeparate` («Mantener separada») |

En `"changed"`, la pantalla 24 también muestra «Estado: Completada → Sigue completada». No es un cambio de Moodle: el frontend lo deduce de `Task.completed`, porque Moodle nunca cambia `completed`.

### 2.7 `TaskChange` («Mis cambios») — `IMPLEMENTADO` (hito 5, CP-008)

Pantalla 26. Historial de lo que el estudiante modificó en una tarea importada.

| Campo | Tipo |
|---|---|
| `id` | string |
| `versionId` | string; agrupa los campos guardados en una misma versión de la tarea |
| `kind` | `"mine" \| "moodleOverride"` — `NUEVO` (CP-001). La pantalla 26 muestra dos tipos de entrada: `"mine"` = «Cambiaste la fecha: Hoy 23:59 → Hoy 20:00»; `"moodleOverride"` = «Moodle actualizó la descripción. Se aplicó su versión y se guardó la tuya aquí», con el botón «Volver a mi versión» |
| `field` | `"title" \| "description" \| "dueDate" \| "dueTime" \| "subjectId"` |
| `moodleValue` | string \| null (lo último que envió Moodle) |
| `myValue` | string \| null |
| `changedAt` | string ISO |

**Retención y reversión (`CP-008`, aprobada por Leo el 2026-12-14):** las filas de campo se agrupan por `versionId`; se conservan como máximo las 10 versiones más recientes por tarea. Al completar o borrar la tarea, el historial se elimina; al desvincularla de Moodle con «Conservar», se mantiene. `POST /tasks/:id/revert` no lleva cuerpo: en una sola operación restaura todos los campos con cambios locales a sus últimos `myValue`; los campos sin cambios locales no se modifican. No hay fusión campo por campo en la interfaz. La selección explícita de una versión histórica no forma parte de este hito.

### 2.8 `Notification` — `NUEVO`

Pantallas 20 y 41.

| Campo | Tipo | Reglas |
|---|---|---|
| `id` | string | |
| `type` | `"reminder" \| "overdue" \| "sync" \| "review"` | Confirmado con la pantalla 41: recordatorio («Recordatorio de 1 día antes»), vencida («venció»), sincronización («Moodle sincronizó 24 eventos») y revisión («Tienes 7 cosas por revisar») |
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
  - `subjectId=<id>` o `subjectId=none` (solo «Sin materia»). El id: letras, números, `-` o `_`, hasta 64. Un id con esa forma que no existe devuelve `200 []`.
  - `completed=true|false`, exactamente en minúsculas.
  - `priority=low|medium|high`.
- → `200 Task[]`, ordenadas por `createdAt` descendente. **Excluye las archivadas** (v0.2).
- Errores (`IMPLEMENTADO`, CP-003, decisión de Leo del 2026-12-14): `400` si un valor no es uno de los admitidos (p. ej. `completed=foo` o `TRUE`), si un parámetro se repite (`?completed=true&completed=false`) o llega con forma de objeto (`?priority[x]=1`), o si el parámetro no existe (`?compelted=true`). Antes se ignoraban y la API devolvía datos que el cliente no había pedido.
- **Regla general (CP-003):** cada ruta declara los parámetros de consulta que admite; las que no admiten ninguno (todas salvo `GET /tasks` y `DELETE /subjects/:id`) responden `400` si reciben alguno.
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
  - título vacío o de más de 250 caracteres;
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
  - Un título vacío o de más de 250 caracteres da `400`.
  - `subjectId: null` deja la tarea sin materia.
- → `200 Task` · `400` · `404`.
- `IMPLEMENTADO` (hito 5): si la tarea está **vinculada a Moodle** y el estudiante cambia título, descripción, fecha, hora o materia, el backend guarda **una versión** (`TaskChange` `kind: "mine"`, una fila por campo cambiado, con `moodleValue` = lo último que mandó Moodle y `myValue` = lo nuevo) y `hasLocalChanges` pasa a `true`. Reenviar los mismos valores no crea versión. Completar la tarea borra su historial. Las manuales y las ya desvinculadas no registran ediciones nuevas.
- `IMPLEMENTADO`: `reminders` y `reminderAt` (CP-010) y la regla de 3 000 caracteres de `description` (Q-05) se validan aquí con `400` y `field`. Un `PUT` que mueve la fecha límite **antes** del `reminderAt` guardado da `400` con `field: "reminderAt"`.

**PATCH `/api/tasks/:id/toggle`** — `IMPLEMENTADO` → `200 Task` (invierte `completed`) · `404`.

**DELETE `/api/tasks/:id`** — `IMPLEMENTADO` → `204` · `404`. Si era de Moodle, guarda una lápida (`dismissed_external_uids`) y no se vuelve a importar.

**PATCH `/api/tasks/reassign-subject`** — `IMPLEMENTADO`
- Cuerpo: `{ "fromSubjectId", "toSubjectId" }`.
- → `200 { "moved": number }`.
- Errores: `400` si son la misma materia, si el destino no existe o si falta un campo; `404` si el origen no existe.

**GET `/api/tasks/archived`** — **RETIRADO** (CP-006 paso B, 2026-12-16). Se reemplazó por `GET /api/review?type=missing` (§ 3.6)
→ La ruta **ya no existe**: `/api/tasks/archived` se lee como el id «archived» y responde `404`. El frontend confirmó que dejó de usarla (Q-09).

**POST `/api/tasks/:id/confirm`** — **RETIRADO** (CP-006 paso B, 2026-12-16). Equivale a `POST /api/review/:id/resolve { action: "keep" }`
→ La ruta **ya no existe** (`404`). Usa `POST /api/review/:id/resolve { "action": "keep" }`.

**GET `/api/tasks/:id/changes`** — `IMPLEMENTADO` (26) → `200 TaskChange[]` (más reciente primero; `[]` si no hay) · `404`. También registra `kind: "moodleOverride"` cuando en Revisión eliges «Aceptar lo de Moodle» sobre una tarea que habías tocado: se guarda **tu** versión junto a la de Moodle.

**POST `/api/tasks/:id/revert`** — `IMPLEMENTADO` (26: «Volver a mi versión»)
- Sin cuerpo. En una operación atómica restaura todos los campos con cambios locales a sus valores más recientes del estudiante; conserva intactos los campos que no tienen cambios locales.
- → `200 Task` · `404` · `409` si la tarea no es de Moodle o no tiene cambios locales que restaurar.
- Regla: la versión del estudiante se mantiene hasta que Moodle vuelva a cambiar esa tarea. Se conservan hasta 10 versiones por tarea; al completarla o borrarla se elimina su historial. Al desvincularla con «Conservar», el historial permanece.

**GET `/api/stats`** — `NUEVO` (CP-011) → `200 { "completedTotal": number, "open": number }`.
- `completedTotal`: contador histórico por cuenta. Sube al completar una tarea; **no baja** al borrarla (a mano ni por el job de 24 h); **solo baja** si se desmarca «completada». Actualización atómica en la BD.
- `open`: tareas pendientes visibles (no completadas y sin aviso «ya no está en Moodle» abierto).
- Inicio muestra `completedTotal / (completedTotal + open)`.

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
| `into` sin `tasks=merge`, un parámetro repetido o uno desconocido (CP-003) | No cambia nada | `400` |

- Reasignar tarea por tarea = `PUT /api/tasks/:id` y luego `DELETE` sin opción.
- `IMPLEMENTADO` (27, hito 4): el `409` no cambia. La ventana lee `Subject.moodleCourseCode` (ya viene en `GET /subjects`) y, si no es `null`, hace la segunda pregunta y después de borrar guarda la regla con `PUT /api/moodle/courses/:code` (§ 3.5). Al borrar la materia también se cierran sus avisos de Revisión.

### 3.4 Ajustes — `IMPLEMENTADO` (CP-002)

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
- `IMPLEMENTADO` (CP-002): `200 MoodleConnection` (§ 2.5) más dos campos extra: `"mode": "sample" | "real" | null` (`"sample"` solo fuera de producción) y `"problem": string | null`.
- Es la **única** forma de leer el estado de la conexión. No existe `GET /api/moodle/connection`: la URL del calendario es de solo escritura (decisión de Leo, 2026-12-14).

**POST `/api/moodle/sync`**
- `IMPLEMENTADO`: `200 SyncSummary`.
```json
{ "processed": 24, "created": 3, "updated": 2, "skipped": 13, "dismissed": 1,
  "incomplete": 1, "subjectsCreated": 2 }
```
- `IMPLEMENTADO` (hito 4): añade `"review": { "missing": n, "duplicate": n, "changed": n, "subject": n, "returned": n }` y `"duplicatesDiscarded": n`.
  - `review` cuenta los avisos **nuevos de esa sincronización**, no los abiertos en total (esos están en `reviewCounts`). Una segunda sincronización con el mismo calendario da todo `0`.
  - `duplicatesDiscarded` = eventos descartados sin avisar por tener la misma huella (título normalizado + materia + fecha) que otra tarea.
  - `archived` y `restored` **se retiraron** (CP-006 paso B, 2026-12-16): ya no vienen en el JSON. Una tarea que deja de venir en el calendario genera un aviso `missing` (cuenta en `review.missing`).
  - Reglas por tarea ya existente: si Moodle cambia una tarea que **no** editaste ni completaste, se aplica sin avisar (`updated`). Si la editaste o completaste, **no se pisa**: va a Revisión `changed`. Una completada sigue completada.
- Errores, nunca con la URL:
  - `429` si se superan 10 descargas por cuenta y minuto (cuentan guardar, probar y sincronizar, también los intentos rechazados);
  - `503` sin configurar o con URL no permitida;
  - `504` si Moodle tarda demasiado;
  - `502` si Moodle no responde, responde con error, intenta redirigir a otro sitio, devuelve algo que no es un calendario o un calendario demasiado grande.
- Reglas:
  - **Tareas importadas antes de la v0.4** (sin copia de lo último que mandó Moodle): si se modificaron alguna vez (`updatedAt` posterior a `createdAt`) se tratan como editadas por el estudiante: Moodle **avisa** (`changed`) en vez de sobrescribirlas; si nunca se modificaron, se actualizan sin aviso. Solo afecta a la primera sincronización de cada tarea.
  - Una descarga fallida o un calendario vacío **no** archiva ni borra nada.
  - La sincronización es idempotente.
  - `IMPLEMENTADO` (hito 4): dos sincronizaciones simultáneas de la misma cuenta no duplican nada: la segunda responde `409` mientras la primera corre. El candado vive en la memoria de UNA instancia del servidor; con varias (AWS) habrá que moverlo a la BD.

**PUT `/api/moodle/connection`** — `IMPLEMENTADO` (CP-002; 14: conectar o «Cambiar URL»; 21)
- Cuerpo: `{ "url": string }`.
- → `200 MoodleConnection`.
- Validación (`IMPLEMENTADO`, CP-004, decisión de Leo del 2026-12-14: el campo solo acepta la URL del calendario de Moodle y el servidor nunca visita destinos internos):
  - **Forma de Moodle:** `https://<dominio>/…/calendar/export_execute.php` con `userid` numérico y `authtoken` (letras, números, `-`, `_`). Es la URL de Moodle > Calendario > Exportar calendario > Obtener URL del calendario. Moodle puede estar en una subcarpeta.
  - **Sin destinos internos**, antes de hacer ninguna petición: solo `https` y puerto estándar (443), sin usuario ni contraseña en la URL, sin IP escritas a mano (`https://10.0.0.5/`, `https://[::1]/`, `https://2130706433/`) y sin nombres internos (una sola palabra como `db` o `backend`, `localhost`, y los terminados en `.local`, `.internal`, `.localhost`, `.lan`, `.intranet`, `.corp`, `.home.arpa`).
  - **IP real al conectar:** el nombre se resuelve en el momento de conectar y se rechaza si **cualquiera** de sus IP es privada, de loopback, link-local (incluye `169.254.169.254`, metadatos de AWS), NAT de operador, multicast, reservada o de documentación, en IPv4 o IPv6 (también una IPv4 envuelta en IPv6). Así un dominio público que apunte a la red interna, o que cambie de respuesta entre la comprobación y la conexión (DNS rebinding), tampoco pasa. Las redirecciones solo se siguen al mismo origen y cada salto pasa por la misma comprobación.
  - la URL responde con un `.ics` válido, porque el backend la prueba antes de guardarla.
  - Única excepción, solo fuera de producción: `http://localhost…/api/dev/moodle-sample.ics` (calendario de ejemplo).
- Si no es válida: `400` con `field: "url"` y la URL anterior se conserva. Dos mensajes posibles, a propósito sin más detalle: uno si la URL no tiene la forma permitida («La URL de Moodle no es válida. En Moodle ve a Calendario > Exportar calendario…») y otro, **único**, para cualquier fallo al descargarla o leerla («No se pudo validar un calendario .ics en esa URL…»). Así el campo no sirve de sonda para averiguar qué hay en una red.
- La URL se guarda **cifrada** (clave solo en `.env`) y es de **solo escritura**: ninguna respuesta, log ni endpoint la devuelve; solo se muestra el dominio.
- `503` si el servidor no tiene `MOODLE_ENCRYPTION_KEY` (error de configuración, no de la URL).

**POST `/api/moodle/connection/test`** — `IMPLEMENTADO` (CP-002; «Probar conexión»)
- Cuerpo opcional: `{ "url" }` para probar una URL antes de guardarla. Sin cuerpo, prueba la guardada.
- → `200 { "ok": true, "events": 24 }`.
- Con `{ "url" }` (URL nueva): las mismas reglas y los mismos dos mensajes `400` de `PUT /connection` (CP-004).
- Sin cuerpo (URL guardada): los errores `502`/`503`/`504` de la sincronización, con el motivo, porque esa URL ya pasó la validación.

**DELETE `/api/moodle/connection`** — `IMPLEMENTADO` (CP-002; 14: «Desconectar», con diálogo de confirmación) → `204`. Borra la URL. Las tareas importadas se quedan.

**GET `/api/moodle/courses`** — `IMPLEMENTADO` (D-07, hito 4; 25, 27)
- → `200 Array<{ "code": string, "subjectId": string | null, "policy": "assign" | "recreate" }>`.
- Sustituye a `MOODLE_COURSE_NAMES` del `.env`: los nombres por curso pasan a la BD, por cuenta. La variable del `.env` **sigue funcionando** como respaldo (da el nombre cuando no hay materia ni regla); se retirará cuando la pantalla de Configuración → Materias permita gestionar las reglas.
- Solo lista **reglas** guardadas (por `PUT` o por «Fusionar» en Revisión), ordenadas por código. Para saber de qué curso viene una materia, usa `Subject.moodleCourseCode`.

**PUT `/api/moodle/courses/:code`** — `IMPLEMENTADO` (D-07, hito 4)
- Cuerpo: `{ "subjectId": string | null, "policy": "assign" | "recreate" }`. Los dos campos son obligatorios (`subjectId: null` = «Sin materia»; omitirlo es un error).
- → `200 { "code", "subjectId", "policy" }` (crea o reemplaza la regla de ese código; no distingue mayúsculas).
- `400` con `field`: `code` (vacío, más de 200 caracteres o con saltos de línea), `policy` (distinta de `assign`/`recreate`) o `subjectId` (no es texto ni `null`, o la materia no existe en esta cuenta).
- Si la materia a la que apunta una regla se borra, la regla pasa a `subjectId: null` («Sin materia»).
- `assign` = las tareas de ese curso llegan a `subjectId` (o «Sin materia»); `recreate` = la materia se vuelve a crear al importar.
- D-07, aprobado: endpoint propio. La ventana de la pantalla 27 lo usa para la segunda pregunta y Configuración → Materias puede revisar las reglas.
- **Cómo decide la sincronización la materia de un evento:** (1) regla `assign` del curso → esa materia o «Sin materia»; (2) la materia que ya viene de ese código; (3) el nombre (`MOODLE_COURSE_NAMES` o el propio código): si existe una materia con ese nombre se **adopta** (queda ligada al código); (4) si no existe, se crea con `moodleCourseCode` y, si hace falta preguntar, se levanta un aviso `subject`. Con `recreate` se salta el paso 1.
- **Flujo de la ventana 27** («Dejar sin materia» en una materia de Moodle): `DELETE /subjects/:id?tasks=unassign`, y después `PUT /moodle/courses/:code { subjectId: null, policy: "assign" }` para que no la recree, o `{ policy: "recreate" }` para que sí. Si el frontend no llama al `PUT`, la siguiente sincronización la **recrea** (con aviso) y las tareas que no editaste vuelven a ella.

### 3.6 Revisión — `IMPLEMENTADO` (hito 4)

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

Los contadores vienen en `MoodleConnection.reviewCount` (total) y `reviewCounts` (por subpestaña).

**Cómo se comporta hoy (hito 4):**
- `GET /api/review` acepta solo `type` (otro parámetro o un `type` desconocido → `400`). Antes de responder aplica el borrado automático vencido (ver abajo).
- `POST /api/review/:id/resolve`: `404` si el id no existe (también si no es un UUID o es de otra cuenta); `409` si ya se resolvió; `400` si la acción no corresponde al tipo o faltan datos (`field: "action"`, `"keepTaskId"`, `"name"` o `"intoSubjectId"`). Respuesta `{ resolved, task }`: `task` es la tarea afectada, o `null` si se borró (`discard`). En `keepOne` devuelve la tarea que queda.
- Acciones por tipo, tal cual § 2.6: `missing` → `keep`, `discard` · `duplicate` → `keepBoth`, `keepOne` + `keepTaskId` · `changed` → `acceptMoodle`, `keepMine` · `returned` → `relink`, `keepSeparate`. `subject` → `rename` + `name` (409 si otra materia ya se llama así), `merge` + `intoSubjectId` (mueve las tareas, guarda la regla `assign` del curso y borra la materia), `keepSeparate`. Fusionar o desasignar una materia **no** provoca avisos falsos de «Cambió en Moodle».
- **Las tareas con un aviso `missing` abierto no salen en `GET /api/tasks`** (siguen existiendo: `GET /api/tasks/:id` las devuelve). Al resolver con `keep` vuelven a la lista; con `discard` se borran y dejan lápida.
- `keep` pone `linkedToMoodle: false` y `confirmedAt` = cuándo la conservaste (es el `keptAt` del aviso `returned`). Conserva `externalUid`.
- `relink` copia los datos que Moodle mandó (título, descripción, fecha, materia, enlace) y vuelve a vincular.
- `keepOne`: borra la otra tarea; si era de Moodle deja lápida y no vuelve.
- `keepMine` y `keepSeparate` se recuerdan: no se vuelve a avisar de lo mismo hasta que Moodle cambie **otra vez** esa tarea.
- **Borrado automático:** con `missingTaskMode: "autoDelete"` y `autoDeleteDays: N`, un `missing` se borra (con lápida) cuando pasan N días desde su `createdAt`. Se aplica al sincronizar, al leer `GET /api/review` y al leer `GET /api/moodle/status`. `autoDeleteAt` solo viene en los `missing` y solo con ese modo. Los demás tipos nunca se borran solos.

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
| `POST /api/auth/register` | `{ "name", "email", "password" }` | `201 User` y abre sesión | `400` (contraseña de menos de 8 caracteres, como indica la pantalla 30; correo inválido). «Repite la contraseña» solo se comprueba en el frontend · `409` correo ya registrado |
| `POST /api/auth/login` | `{ "email", "password" }` | `200 User` y abre sesión | `401` con un mensaje genérico («Correo o contraseña incorrectos», 29) · `429` `PENDIENTE` |
| `POST /api/auth/logout` | — | `204` | — |
| `GET /api/auth/me` | — | `200 User` | `401` sin sesión |
| `GET /api/auth/session` | — | `200 { "startedAt", "lastActiveAt", "expiresAt" }` (CP-001; pantalla 32: «Abierta en este navegador desde hoy, 15:40. Expira tras 7 días sin actividad») | `401` |
| `PUT /api/auth/me` | `{ "name"?, "email"? }` | `200 User` | `400` · `409` correo usado |
| `PUT /api/auth/password` | `{ "currentPassword", "newPassword" }` | `204` | `400` · `401` contraseña actual incorrecta |
| `GET /api/account/export` | — | `200` JSON con `{ tasks, subjects, settings }` **sin** la URL de Moodle | — |
| `POST /api/account/delete-data` | `{ "password" }` (D-08, aprobado: `POST`, porque muchos proxies ignoran el cuerpo de un `DELETE`) | `204`. Borra **solo** los datos de esa cuenta y cierra la sesión | `401` contraseña incorrecta (pantalla 18, estado Error) |

---

## 4. Integración frontend-backend (pantallas → endpoints)

| Pantallas de Figma | Vista | Endpoints |
|---|---|---|
| 01, 53 | Inicio (dashboard) | `GET /tasks`, `GET /subjects`, `GET /auth/me` (saludo). Métricas y «Por materia» se calculan en el frontend |
| 02, 03, 13, 08, 09, 34 | Tareas: Tablero, Lista, Calendario y móvil | `GET /tasks` (`?subjectId=none` para «Sin materia»), `PATCH /tasks/:id/toggle`, `PUT /tasks/:id` (arrastrar en Kanban) |
| 04, 33, 44, 46 | Nueva tarea | `POST /tasks`, `GET /subjects` |
| 10, 11, 35 | Edición, día y hora, recordatorio | `PUT /tasks/:id` (incluye `reminders` y `reminderAt`, `IMPLEMENTADO`), `DELETE /tasks/:id`, `GET /settings` (zona horaria y formato de hora) |
| 12 | Elegir o crear materia | `GET /subjects`, `POST /subjects` |
| 26 | Mis cambios | `GET /tasks/:id/changes`, `POST /tasks/:id/revert` |
| 16, 27 | Configuración → Materias; borrar con tareas | `GET/POST/PUT /subjects`, `DELETE /subjects/:id[?tasks=…]`, `PUT /moodle/courses/:code` |
| 07, 36, 37, 42, 45 | Moodle → Resumen | `GET /moodle/status`, `POST /moodle/sync` |
| 22–25, 38–40, 43, 47 | Moodle → Revisión | `GET /review[?type=]`, `POST /review/:id/resolve` |
| 14, 19, 21 | Configuración → Sincronización | `PUT/POST/DELETE /moodle/connection…`, `GET/PUT /settings` |
| 15 | Configuración → Tema | Ninguno (`localStorage`) |
| 20 | Configuración → Notificaciones | `GET/PUT /settings` |
| 28 | Configuración → General | `GET/PUT /settings` |
| 17, 32 | Perfil, seguridad y sesión | `GET/PUT /auth/me`, `GET /auth/session`, `GET/PUT /settings`, `PUT /auth/password`, `POST /auth/logout`, `GET /account/export` |
| 18 | Borrar todos mis datos | `POST /account/delete-data` («¿Quieres una copia antes?» usa `GET /account/export`) |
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
  - D-09, aprobado: **no** pasa a `source: "manual"`. Así no hay que cambiar el `CHECK` de la BD (que exige `externalUid` NULL en las manuales). La interfaz la muestra como tarea normal, sin «Lo actualiza Moodle».

### 5.2 Transición del archivo v0.2 a Revisión v0.4
> **Estado (2026-12-16): COMPLETADO.** La sincronización ya no archiva (hito 4), la migración `007_archive_to_review.sql` convirtió las tareas archivadas en avisos `missing` y, al confirmar el frontend que dejó de usarlos (Q-09), se **retiraron** `GET /tasks/archived`, `POST /tasks/:id/confirm`, `Task.archivedAt` y `SyncSummary.archived`/`restored`. El texto de abajo se conserva como historial.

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
- Con el volumen esperado (cientos de tareas por estudiante) basta. P-02, aprobado: no se pagina. Si una cuenta supera unas 1000 tareas, se propondrá `?limit=&cursor=`.
- Orden por vencimiento: `dueDate` y después `dueTime`; sin hora va al final del día y sin fecha, al final.

### 6.2 Fechas y horas
- `dueDate` y `dueTime` son **locales**, sin zona: «23:59 del 20» significa lo mismo para el estudiante esté donde esté. Ver `PLAN-REDISENO.md` § 4.
- Los instantes (`createdAt`, `lastSyncAt`, `moodleUpdatedAt`, `readAt`…) van en UTC (ISO 8601). El frontend los muestra en la zona del estudiante.

### 6.3 Zona horaria — `IMPLEMENTADO` en la importación de Moodle (D-03 y CP-007), `NUEVO` en el resto
- **`IMPLEMENTADO` (CP-007, 2026-12-14):** al sincronizar, Moodle manda la hora como un instante en UTC y el backend la lee en `Settings.timezone` (por defecto `America/Guayaquil`) para guardar `dueDate` y `dueTime`. Ejemplo: `04:59 UTC del 31 oct` → `dueDate: "2026-10-30"`, `dueTime: "23:59"` (**el día puede cambiar**). Un evento de día completo (`VALUE=DATE`) no trae hora y no cambia de día. Una hora «flotante» (sin zona) se lee tal cual. Una zona inválida cae en la de por defecto. Los segundos se descartan.
- **Si el estudiante cambia su zona horaria**, la siguiente sincronización vuelve a leer las tareas de Moodle en la zona nueva: las que no tocó se actualizan **sin aviso**; las que editó o completó generan un aviso `changed` si cambia el día o la hora.
- **Todavía no (`NUEVO`):** el backend no usa la zona para recordatorios ni para «vencida» (hito 6); el frontend calcula «vencida» con el reloj del navegador.
- **Acordado:** `settings.timezone`, por defecto `America/Guayaquil`. El backend la usa para los recordatorios y el aviso diario de vencidas; el frontend, para calcular «vencida» con la zona de la cuenta en lugar de la del navegador.

### 6.4 Archivos
No hay archivos en el alcance de este contrato. La foto de perfil (aplazada, D-06) y los PDF de Documentos llegan con el hito 11. El `.ics` de Moodle no trae adjuntos. Los enlaces de la descripción se muestran como enlaces clicables en el frontend.

### 6.5 Carga de información
- **Al abrir la app:**
  1. `GET /auth/me` (`401` lleva a la pantalla 29).
  2. En paralelo: `GET /tasks`, `GET /subjects`, `GET /settings`, `GET /moodle/status` y `GET /notifications?unread=true`.
  3. Si `syncOnOpen` y `configured`, `POST /moodle/sync` en segundo plano.
- **Estados:** mientras carga, esqueletos (50). Si falla la red o la API, «Sin conexión» con los últimos datos y las escrituras desactivadas (51). Tras 10 s sin respuesta se muestra el error.
- `IMPLEMENTADO` (pantalla 51): el frontend consulta `GET /api/health` al abrir, cada 30 s, al recuperar la red y al volver a la pestaña, con un límite de 5 s por consulta. Al reconectar recarga tareas, materias y el estado de Moodle.
- **Notificaciones:** consulta al abrir y cada 5 minutos con la app visible (`PENDIENTE` el intervalo). No hay WebSocket.

### 6.6 Seguridad
- La URL de Moodle no aparece nunca en respuestas, logs ni errores.
- `IMPLEMENTADO` (CP-004): el servidor no descarga URL que apunten a la red interna; reglas en § 3.5 (`PUT /moodle/connection`).
- `IMPLEMENTADO`: parámetros de consulta en lista blanca por ruta (CP-003, § 3.2) y límite de descargas de Moodle por cuenta (`429`, § 1.5). El límite vive en memoria: con varias instancias del backend (hito 13) habrá que moverlo a la BD o a Redis.
- Los mensajes de inicio de sesión no revelan si el correo existe.
- El aislamiento por cuenta se prueba con un test de «una cuenta no ve los datos de otra» (`404`).
- Las cookies son `httpOnly`. Si hay cookies entre orígenes, se valida el `Origin` en las escrituras.

---

## 7. Dependencias: qué **no** implementar todavía

Las decisiones D-01 a D-09, P-01, P-02 y CP-001 están aprobadas (ver [`CHANGE_PROPOSALS.md`](../colaboracion/CHANGE_PROPOSALS.md)). Ningún agente cambia este contrato por su cuenta. Quedan estos detalles sin definir: quien llegue a ellos lo propone en `CHANGE_PROPOSALS.md` y sigue con lo que no depende de ellos.

| Detalle `PENDIENTE` o `POR VERIFICAR` | Bloquea | Se puede avanzar sin él |
|---|---|---|
| Límite de intentos de inicio de sesión (`429`) | Respuesta `429` y su mensaje | Inicio de sesión sin límite durante el desarrollo |
| Dos sincronizaciones simultáneas (§ 3.5): `409` a la segunda o ignorarla | Ese caso concreto | Toda la sincronización |
| Límite de `GET /notifications` (§ 3.7) e intervalo de consulta (§ 6.5) | Ajuste fino | Centro de notificaciones con 50 elementos y consulta cada 5 minutos como valores provisionales |
| ~~Origen de `Task.externalUrl`~~ **Verificado (2026-12-17):** Moodle no manda `URL`; solo hay enlace en algunas descripciones | Botón «Abrir en Moodle» | Mostrarlo solo si `externalUrl` no es `null` |
| Base URL de producción (§ 1.1) | Despliegue (hito 13) | Todo el desarrollo local |
| Canales de aviso fuera de la app (`notificationChannel: "inAndOut"`) | Envío por correo o al móvil | Avisos dentro de la app |
| Documentos e IA (pantallas 05 y 06) | Su contrato (hitos 11 y 12) | Todo lo demás |
