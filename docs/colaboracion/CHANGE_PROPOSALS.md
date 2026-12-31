# Propuestas de cambio — StudyFlow

Registro de propuestas de cambio al contrato de la API, la arquitectura o los documentos compartidos, y de las **decisiones pendientes** que necesitan aprobación de Leo. Procedimiento completo en [`AGENT_RULES.md`](AGENT_RULES.md) § 3.

> **Ningún agente puede cambiar el contrato ni aprobar una propuesta.** Solo Leo (propietario del proyecto) cambia el «Estado» a aprobado o rechazado. Mientras una propuesta esté pendiente, lo que bloquea no se implementa (ver `API_CONTRACT.md` § 7).

## Cómo registrar una propuesta

1. Crea una rama `docs/cp-NNN-descripcion` desde `develop`.
2. Copia la plantilla y añádela **al final** de la sección «Registro». Nunca borres ni edites propuestas ajenas, y nunca reutilices un número.
3. Usa el siguiente número libre: `CP-001`, `CP-002`… Las decisiones pendientes heredadas del primer análisis usan `D-NN` (decisión) y `P-NN` (propuesta).
4. Pon el estado **pendiente** y deja vacía «Decisión del usuario».
5. Abre un PR hacia `develop` con el título `docs: CP-NNN <resumen>`.
6. Cuando Leo decida, se actualizan **solo** los campos «Estado» y «Decisión del usuario», con la fecha. Si se aprueba, el cambio del contrato va en un PR aparte que cita `CP-NNN`.

Estados posibles: **pendiente**, **aprobado**, **rechazado**. Si la propuesta pierde vigencia, se marca **rechazado** con el motivo «retirada por el solicitante».

## Plantilla

```markdown
### CP-NNN — Título breve
- **Fecha:** AAAA-MM-DD
- **Agente solicitante:** Claude (frontend) | Antigravity (backend) | Leo
- **Descripción:** qué se quiere cambiar, en una o dos frases.
- **Justificación:** funcional (qué pantalla o regla lo necesita) y técnica (por qué así).
- **Archivos o módulos afectados:** p. ej. `docs/api/API_CONTRACT.md` § 3.2, `backend/src/...`, `frontend/src/api/...`
- **Impacto en frontend:** qué tiene que cambiar o adoptar.
- **Impacto en backend:** qué tiene que implementar o cambiar.
- **Compatibilidad:** compatible (solo añade) | incompatible (rompe a clientes actuales; plan de transición).
- **Estado:** pendiente
- **Decisión del usuario:** —
```

## Registro

### D-01 — Actualizar `CLAUDE.md` y `README.md` con el reparto entre agentes
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** `CLAUDE.md` dice que Claude construye frontend y backend en ramas `feat/...`. Hay que reflejar el reparto de `AGENT_RULES.md` (Claude: frontend; Antigravity: backend; ramas `feature/*` y `docs/*` hacia `develop`). También hay que corregir las líneas desactualizadas de la hoja de ruta: punto 8 de `CLAUDE.md` y punto 7 de `README.md`, que dan como pendiente una regla de sincronización que ya está hecha.
- **Justificación:** los agentes leen `CLAUDE.md` al empezar; si contradice a `AGENT_RULES.md`, uno de los dos puede tocar código ajeno.
- **Archivos o módulos afectados:** `CLAUDE.md`, `README.md`.
- **Impacto en frontend:** ninguno en el código.
- **Impacto en backend:** ninguno en el código.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. En la revisión del PR #15, el propietario pidió actualizar `CLAUDE.md` y `README.md` con el reparto (Claude: frontend; Antigravity: backend; ramas `feature/frontend`, `feature/backend` y `docs/shared-agent-context`; `develop` como integración) y corregir la hoja de ruta. Aplicado en ese mismo PR.

### D-02 — Mecanismo de sesión
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** elegir entre tabla de sesiones en PostgreSQL con cookie `httpOnly` (recomendado) y cookie firmada sin estado (JWT en cookie).
- **Justificación:** la pantalla 32 pide «Cerrar sesión» y la expiración tras 7 días sin actividad. Con tabla de sesiones, cerrar sesión invalida de verdad y renovar por actividad es una simple actualización. Con JWT, cerrar sesión solo borra la cookie del navegador.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 1.6 y § 3.8; backend (autenticación); frontend (`credentials: 'include'`, manejo de `401`).
- **Impacto en frontend:** idéntico en ambos casos: cookie automática y `401` abre la pantalla 31.
- **Impacto en backend:** tabla `sessions` y middleware, o firma y verificación del token.
- **Compatibilidad:** compatible (es nuevo).
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): tabla de sesiones en PostgreSQL con cookie `httpOnly` (la opción recomendada).

### D-03 — Zona horaria del estudiante
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** guardar `settings.timezone` (IANA, por defecto `America/Guayaquil`) y usarlo en el backend para los recordatorios y en el frontend para calcular «vencida».
- **Justificación:** el perfil (17 y 32) muestra «Zona horaria». Con la hora de entrega, la misma tarea vence en instantes distintos según la zona, y los recordatorios del servidor necesitan saberla.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.4 y § 6.3.
- **Impacto en frontend:** leer la zona de los ajustes en lugar de la del navegador.
- **Impacto en backend:** validar la zona y usarla en los recordatorios.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): `settings.timezone` con `America/Guayaquil` por defecto.

### D-04 — Recordatorios por tarea
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** campo `Task.reminders: number[] | null` (minutos antes del vencimiento). `null` usa `settings.reminderOffsets`.
- **Justificación:** la pantalla 35 permite cambiar el recordatorio de una tarea y la 20 dice «En cada tarea puedes cambiarlo».
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1; tabla `tasks` o una tabla aparte.
- **Impacto en frontend:** selector en la edición.
- **Impacto en backend:** columna o tabla nueva y generación de notificaciones.
- **Compatibilidad:** compatible (campo opcional nuevo).
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): `Task.reminders: number[] | null`; `null` usa los ajustes generales.

### D-05 — ¿Tema y acento en la cuenta o en el navegador?
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** propuesta por defecto: `localStorage`, sin API. Alternativa: añadir `theme` y `accent` a `Settings` para que viajen entre dispositivos.
- **Justificación:** la pantalla 15 no indica si la preferencia es del dispositivo o de la cuenta.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.4.
- **Impacto en frontend:** mínimo en ambos casos.
- **Impacto en backend:** ninguno con `localStorage`; dos campos con la alternativa.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): tema y acento en `localStorage`, sin API.

### D-06 — Foto de perfil
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** la pantalla 17 tiene «Cambiar foto». Propuesta: aplazarla y mostrar las iniciales (componente Avatar) hasta el hito de Documentos, que traerá la subida de archivos.
- **Justificación:** subir y guardar imágenes requiere almacenamiento (local o S3) y validación, que todavía no existen.
- **Archivos o módulos afectados:** ninguno por ahora.
- **Impacto en frontend:** ocultar o desactivar «Cambiar foto» con «Próximamente».
- **Impacto en backend:** ninguno por ahora.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): foto de perfil aplazada hasta el hito de Documentos; avatar con iniciales y «Cambiar foto» como «Próximamente».

### D-07 — Reglas de cursos de Moodle: ¿endpoint propio?
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** exponer `GET/PUT /api/moodle/courses` (contrato § 3.5) o gestionar las reglas de curso solo a través de las acciones de Revisión (`rename`, `merge`) y del borrado de materias.
- **Justificación:** la pantalla 27 pregunta qué hacer en las próximas sincronizaciones cuando se borra una materia de Moodle, y la 25 pide poner nombre a los cursos. Un endpoint propio también permitiría revisar y corregir las reglas desde Configuración → Materias.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 3.3, § 3.5 y § 3.6.
- **Impacto en frontend:** la ventana de la pantalla 27 llama al endpoint o pasa la opción en el `DELETE`.
- **Impacto en backend:** tabla de reglas por curso en ambos casos; cambia solo la superficie de la API.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): endpoint propio `GET/PUT /api/moodle/courses`, como estaba en el contrato. La propuesta no recomendaba ninguna opción; se adoptó la del contrato.

### D-08 — Borrar todos mis datos: `DELETE` con cuerpo o `POST`
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** la confirmación lleva la contraseña. Muchos proxies ignoran el cuerpo de un `DELETE`, así que se propone `POST /api/account/delete-data` con `{ password }`.
- **Justificación:** la pantalla 18 pide la contraseña y tiene estado de error.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 3.8.
- **Impacto en frontend:** solo cambia el método.
- **Impacto en backend:** solo cambia la ruta.
- **Compatibilidad:** compatible (es nuevo).
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): `POST /api/account/delete-data` con `{ password }`.

### D-09 — Qué queda de una tarea «Conservada»
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** al conservar una tarea que ya no está en Moodle, ¿pasa a `source: "manual"` o se queda en `"moodle"` con `linkedToMoodle: false`? Para pasar a manual guardando el UID original hay que cambiar el `CHECK tasks_source_uid_check` o guardar el UID en otra columna.
- **Justificación:** `REQUISITOS.md` § v0.4 · 5 dice que se convierte en tarea normal pero guarda su UID para detectar «Volvió a Moodle».
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1 y § 5.1; `backend/db/schema.sql`.
- **Impacto en frontend:** cómo se etiqueta la tarea (insignia «Moodle» o no).
- **Impacto en backend:** migración del `CHECK` o una columna nueva.
- **Compatibilidad:** compatible si se añade una columna; incompatible si cambia el significado de `source`.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): la tarea conservada sigue con `source: "moodle"` y `linkedToMoodle: false`, y guarda su `externalUid`. La propuesta no recomendaba ninguna opción; se adoptó la del contrato porque es compatible y no cambia el `CHECK` de la BD.

### P-01 — Errores con `code` y `field`
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** ampliar el cuerpo de error a `{ "error": string, "code"?: string, "field"?: string }` para marcar el campo exacto en los formularios.
- **Justificación:** las pantallas 29, 30 y 33 muestran errores junto al campo. Hoy el frontend solo puede mostrar un aviso general.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 1.5; `backend/src/errors/AppError.ts`, `sendResult.ts`; `frontend/src/api/client.ts`.
- **Impacto en frontend:** leer `field` cuando venga.
- **Impacto en backend:** añadir `field` a `ValidationError` donde aplique.
- **Compatibilidad:** compatible (campos opcionales; `error` se mantiene).
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): errores con `code` y `field` opcionales; `error` se mantiene.

### P-02 — Paginación de tareas
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** no paginar por ahora. Si alguna cuenta supera unas 1000 tareas, añadir `?limit=&cursor=` a `GET /api/tasks`.
- **Justificación:** el frontend filtra y ordena en memoria. Con cientos de tareas es instantáneo y más simple.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 6.1.
- **Impacto en frontend:** ninguno por ahora.
- **Impacto en backend:** ninguno por ahora.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario aprobó lo propuesto («me parecen bien lo propuesto en change_proposals»): sin paginación por ahora.

### CP-001 — Alinear el contrato con las pantallas de Figma
- **Fecha:** 2026-12-12
- **Agente solicitante:** Claude (frontend)
- **Descripción:** campos que las pantallas muestran y el contrato no tenía:
  - `Task.moodleUpdatedAt` y `Task.externalUrl` (10, 26: «Actualizada por Moodle hoy 18:40», «Abrir en Moodle»).
  - `User.passwordChangedAt` y `GET /api/auth/session` (32: «Cambiada hace 3 meses», «Abierta desde hoy, 15:40»).
  - `MoodleConnection.lastSyncSummary` y `reviewCounts` (07, 22 y 37: métricas de la última sincronización y contador por subpestaña).
  - `ReviewItem.similarSubjectId`, `courseCode`, `importedTaskCount` y `keptAt` (25 y 39).
  - `TaskChange.kind` (26: entradas «Cambiaste…» y «Moodle actualizó…»).
  - Se confirman con el diseño: los tipos de notificación (41), la contraseña de 8 caracteres (30) y los textos de cada acción de Revisión (22–25, 39).
- **Justificación:** sin estos campos el frontend tendría que inventar datos o pedir varias veces la misma información. Es el objetivo que pidió el propietario: que el contrato coincida con el diseño para evitar errores de implementación.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1, 2.3, 2.5, 2.6, 2.7, 3.8 y 4.
- **Impacto en frontend:** usa los campos al implementar esas pantallas.
- **Impacto en backend:** columnas `moodle_updated_at`, `external_url` y `password_changed_at`; guardar el último resumen de sincronización; datos extra en los elementos de Revisión; tipo en el historial de cambios; endpoint de sesión.
- **Compatibilidad:** compatible. Todo es nuevo y no cambia ningún campo existente.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-12. El propietario pidió verificar que el contrato esté acorde al diseño de Figma «para que así no haya errores de implementación». `externalUrl` queda `POR VERIFICAR` hasta comprobar qué trae el `.ics` real.

### CP-002 — Actualizar el contrato tras el Módulo 2 y documentar `GET /api/moodle/connection`
- **Fecha:** 2026-12-13
- **Agente solicitante:** Claude (auditoría de `develop`, ver [`AUDITORIA_DEVELOP.md`](../tecnica/AUDITORIA_DEVELOP.md) O-03)
- **Descripción:** (1) pasar a `IMPLEMENTADO` lo que el backend ya cumple: `Settings` (§ 2.4, 3.4), `MoodleConnection` en `GET /moodle/status` (§ 2.5, 3.5) y `PUT/DELETE /moodle/connection` y `POST /moodle/connection/test`. (2) Decidir sobre `GET /api/moodle/connection`, que el backend expone y el contrato no menciona (devuelve `MoodleConnection` sin `mode`/`problem`): documentarlo o retirarlo. El frontend no lo usa.
- **Justificación:** el contrato debe describir lo que existe; un endpoint fuera del contrato es una puerta que nadie revisa.
- **Archivos o módulos afectados:** `docs/api/API_CONTRACT.md` § 2.4, 2.5, 3.4, 3.5; `backend/src/routes/moodle.routes.ts`.
- **Impacto en frontend:** ninguno.
- **Impacto en backend:** ninguno si se documenta; quitar una ruta si se retira.
- **Compatibilidad:** compatible.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-14. Leo: (1) lo que ya existe pasa a `IMPLEMENTADO` en el contrato; (2) la URL del calendario de Moodle **solo se almacena**: no debe poder leerse con ningún `GET`. Se **retira** `GET /api/moodle/connection` (aunque solo devolvía estado y dominio, duplicaba `GET /moodle/status` y no estaba en el contrato). Aplicado en el PR #22.

### CP-003 — `400` para valores inválidos de `?completed=` en `GET /api/tasks`
- **Fecha:** 2026-12-13
- **Agente solicitante:** Claude (auditoría, O-02)
- **Descripción:** hoy cualquier valor distinto de `true` (p. ej. `TRUE`, `1`, `foo`) se trata como `false` y devuelve las pendientes. Propuesta: aceptar solo `true` y `false`, y responder `400` en otro caso, igual que `priority`.
- **Justificación:** un error silencioso devuelve datos equivocados; un `400` lo hace visible.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 3.2; `backend/src/controllers/task.controller.ts`.
- **Impacto en frontend:** ninguno (no usa el filtro).
- **Impacto en backend:** validar el parámetro y una prueba.
- **Compatibilidad:** compatible para clientes correctos.
- **Estado:** aprobado e implementado (2026-12-14, PR #22)
- **Decisión del usuario:** Leo, 2026-12-14: «aplica petición inválida si los valores son raros o fuera de lo que espera la API». Se amplió a todas las rutas: cada una declara sus parámetros de consulta (`allowQuery`) y responde `400` ante uno desconocido, repetido o con forma de objeto; `completed` solo admite `true`/`false`, `subjectId` un id o `none`, y `DELETE /subjects/:id` valida `tasks`/`into`. Contrato: § 1.5, § 3.2 y § 3.3.

### CP-004 — Rechazar URL de Moodle que apunten a la red interna (SSRF)
- **Fecha:** 2026-12-13
- **Agente solicitante:** Claude (auditoría, O-01)
- **Descripción:** antes de descargar una URL de Moodle (guardar, probar o sincronizar), resolver el nombre y rechazar direcciones privadas, de loopback, link-local y de metadatos (`10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `::1`, `fc00::/7`) y puertos distintos de 443, salvo el calendario de ejemplo en desarrollo. Unificar el mensaje de error de `POST /moodle/connection/test` con una URL nueva.
- **En palabras simples:** Moodle no pide nada; el riesgo está en **nuestro servidor**. Cuando pegas la URL, el servidor de StudyFlow la descarga por ti. Si alguien pegara en lugar de tu URL de Moodle una dirección **interna** (la base de datos, otro servicio de la red de AWS), nuestro servidor iría a pedirla en su nombre, y por el mensaje de error ("no conecta" frente a "no es un calendario") esa persona podría ir descubriendo qué hay dentro de la red. Hoy solo estás tú, así que no hay atacante; importa cuando haya cuentas de otras personas y la app esté en internet.
- **Justificación:** el servidor descarga una URL que escribe el usuario: con cuentas (hito 10) y en AWS (hito 13) se podría usar para explorar la red interna o el servicio de metadatos.
- **Archivos o módulos afectados:** `backend/src/services/ics.downloader.ts`, `moodle.service.ts`; `API_CONTRACT.md` § 3.5 (regla de validación).
- **Impacto en frontend:** ninguno.
- **Impacto en backend:** validación de destino y pruebas (incluida la redirección, que ya se limita al mismo origen).
- **Compatibilidad:** compatible con URL reales de Moodle.
- **Estado:** aprobado e implementado (2026-12-14, PR #22)
- **Decisión del usuario:** Leo, 2026-12-14: «bloquea el uso indebido del espacio para ingresar la URL para que el servidor no visite páginas internas o la BD y únicamente acepte la URL del calendario de Moodle», y «aplica protección de rutas en el backend». Implementado: forma de URL de Moodle (`/calendar/export_execute.php` con `userid` y `authtoken`), solo https y puerto 443, sin IP literales ni nombres internos, comprobación de la IP real al conectar (también contra DNS rebinding), mensaje único al verificar una URL nueva y límite de 10 descargas por cuenta y minuto (`429`). Contrato: § 1.5, § 3.5 y § 6.6.

### CP-005 — Título de tarea de máximo 250 caracteres
- **Fecha:** 2026-12-14
- **Agente solicitante:** Leo (a raíz de la auditoría, O-06)
- **Descripción:** el título de una tarea admite como máximo 250 caracteres tras recortar los espacios de los extremos. Más largo → `400` con `field: "title"`. Las tareas importadas de Moodle con un título más largo se recortan con «…» al importarlas, para que siempre se puedan editar.
- **Justificación:** se aceptaban títulos de 10 000 caracteres que rompen la interfaz; un título es una línea, el detalle va en la descripción.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1 y 3.2; `backend/src/services/task.service.ts`, `moodle.service.ts`; `frontend/src/components/TaskForm.tsx`, `frontend/src/utils/taskRules.ts`.
- **Impacto en frontend:** contador «N/250» y envío bloqueado al pasarse.
- **Impacto en backend:** validación en crear y editar; recorte en la importación. Sin restricción en la BD por ahora (añadirla exigiría una migración que fallaría si ya hay títulos largos guardados).
- **Compatibilidad:** compatible para títulos normales; un cliente que envíe más de 250 recibe `400`.
- **Estado:** aprobado
- **Decisión del usuario:** 2026-12-14. Leo: «Hay que crear una validación de máximo de caracteres para un título, sugiero que 250 están bien». Aplicado en el PR #22. Materias: no se pidió; su nombre sigue sin límite (se puede proponer aparte).

### CP-006 — Retirar el archivo de 2 días (v0.2) y pasar sus tareas a Revisión
- **Fecha:** 2026-12-14
- **Agente solicitante:** Claude (sesión Backend, hito 4)
- **Descripción:** desde el hito 4 la sincronización ya no archiva tareas: las que desaparecen de Moodle van a Revisión («Ya no está en Moodle»). Quedan dos restos del modelo v0.2: (1) las tareas que **ya estaban archivadas** antes del hito 4, que no tienen aviso de Revisión; (2) los endpoints `GET /api/tasks/archived` y `POST /api/tasks/:id/confirm` y los campos `Task.archivedAt` / `confirmedAt`. Propuesta en dos pasos: **A)** migración que convierte cada tarea con `archived_at` no nulo en un aviso `missing` (conservando su fecha de archivo como `createdAt`) y la saca del archivo; **B)** retirar los dos endpoints y `SyncSummary.archived` / `restored`.
- **Justificación:** el contrato (§ 5.2) ya describe esta transición, pero dice que los endpoints se retiran «en el mismo PR en que el frontend deja de usarlos». Hoy el frontend sigue mostrando el archivo (`ArchivedTasks.tsx`), así que hacerlo unilateralmente lo rompería. Mientras tanto, una tarea archivada antiguamente no llega a Revisión y queda solo en la pantalla del archivo.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1, 3.2, 3.5 y 5.2; `backend/db/migrations/` (007), `task.service.ts`, `task.routes.ts`, `moodle.service.ts`; frontend: `ArchivedTasks.tsx`, `api/tasks.ts`, `api/moodle.ts`, `MoodleSyncPage.tsx`.
- **Impacto en frontend:** dejar de llamar a `/tasks/archived` y `/tasks/:id/confirm`; mostrar esas tareas en Revisión (ya soportado); dejar de leer `archived` y `restored`.
- **Impacto en backend:** el paso A es una migración de datos (la explico a Leo antes de aplicarla, por la regla de migraciones con impacto); el paso B es borrar código y pruebas.
- **Compatibilidad:** el paso A es compatible. El paso B es **incompatible** con el frontend actual: debe hacerse cuando el frontend ya no use el archivo.
- **Estado:** aprobado e implementado por completo (paso A 2026-12-14; **paso B 2026-12-16**)
- **Decisión del usuario:** 2026-12-14. Leo: «con lo referente a CP-006 y CP-007 realiza tu parte del lado del backend y en documentación compartida deja al tanto al frontend». **Hecho (backend):** migración `007_archive_to_review.sql` (paso A); `GET /tasks/archived` y `POST /tasks/:id/confirm` quedan **obsoletos** con cabeceras `Deprecation` y `Link` hacia `/api/review`. **Paso B hecho (2026-12-16):** el frontend confirmó (Q-09) que dejó de usarlos y se borraron las dos rutas, `Task.archivedAt` y `SyncSummary.archived`/`restored`. `confirmedAt` se conserva con otro significado («conservada el…»). La columna `tasks.archived_at` queda sin uso en la BD. Contrato § 2.1, § 3.2, § 5.2. Auditoría § 2 sexies.

### CP-007 — Importar la hora de entrega de Moodle
- **Fecha:** 2026-12-14
- **Agente solicitante:** Claude (sesión Backend, hito 4)
- **Descripción:** hoy las tareas importadas de Moodle vencen al **final del día** (`dueTime: null`) aunque el `.ics` traiga una hora. Propuesta: importar la hora en `dueTime`, convertida a la zona horaria del estudiante (`Settings.timezone`, por defecto `America/Guayaquil`), y calcular `dueDate` en esa misma zona.
- **En palabras simples:** Moodle manda «23:59 UTC». En Guayaquil (UTC−5) eso es las 18:59 **del mismo día**; en otra zona podría ser **otro día**. Importar la hora obliga a decidir en qué zona se lee, y hoy `dueDate` se calcula con la zona del servidor, no la del estudiante.
- **Justificación:** REQUISITOS v0.4 · 5 pide importar «fiel a como llega (título, descripción, fecha y hora)» y la pantalla 24 compara `dueTime`. Riesgo: cambia `dueDate` de tareas ya importadas (un día de diferencia posible) y provocaría avisos «Cambió en Moodle» masivos la primera vez.
- **Archivos o módulos afectados:** `backend/src/services/ical.parser.ts`, `moodle.service.ts`, `API_CONTRACT.md` § 2.7 y 3.5; pruebas del parser.
- **Impacto en frontend:** la hora ya se muestra si `dueTime` viene; ninguno si solo se activa.
- **Impacto en backend:** parser con zona horaria, y una decisión de migración (qué hacer con las tareas ya importadas: recalcular en silencio o avisar).
- **Compatibilidad:** compatible en la forma de la API; cambia datos existentes (ver arriba). Alternativa: dejarlo como está hasta el despliegue (hito 13), cuando la zona del servidor será UTC y la del estudiante la de sus ajustes.
- **Estado:** aprobado e implementado (2026-12-14, backend)
- **Decisión del usuario:** 2026-12-14. Leo: «con lo referente a CP-006 y CP-007 realiza tu parte del lado del backend». **Implementado:** el `.ics` se lee con `resolveDue` en `Settings.timezone` (por defecto `America/Guayaquil`); `dueDate` también se calcula en esa zona (corrige el día que antes salía de la zona del servidor). Las tareas ya importadas se re-leen en la siguiente sincronización: las que no tocaste, **sin aviso**; la hora que Moodle empieza a mandar se completa **sin aviso**; las completadas o editadas cuyo día cambie generan «Cambió en Moodle». Contrato § 2.1, § 2.6 y § 6.3. Auditoría § 2 sexies.
### CP-008 — Historial y reversión de «Mis cambios»
- **Fecha:** 2026-12-14
- **Agente solicitante:** Coordinación del hito 5 (decisión de Leo)
- **Descripción:** agrupar las diferencias de una misma versión mediante versionId; conservar como máximo las 10 versiones más recientes por tarea. POST /tasks/:id/revert restaura juntos todos los campos que tienen cambios locales, cada uno a su último myValue; no se seleccionan ni fusionan campos en la interfaz.
- **Retención:** borrar el historial al completar o borrar la tarea; conservarlo si la tarea se desvincula de Moodle con «Conservar».
- **Impacto en backend:** persistencia y límite de versiones por tarea; limpieza transaccional al completar/borrar; reversión atómica y pruebas con memoria y PostgreSQL.
- **Impacto en frontend:** historial agrupado por versión y una acción de reversión conjunta; conservar el historial visible mientras la tarea siga abierta aunque se haya desvinculado.
- **Compatibilidad:** endpoint y entidad son nuevos, aún no implementados; esta decisión no rompe clientes actuales.
- **Estado:** aprobado por Leo el 2026-12-14.
- **Decisión del usuario:** «las últimas 10 versiones sobre una misma tarea. el historial se elimina al completarse una tarea y borrarla»; para revertir: «Todos los campos con cambios locales, juntos». Se conserva el historial hasta completar o borrar cuando la tarea se desvincula.

### CP-009 — Avisar de los campos desconocidos del cuerpo
- **Fecha:** 2026-12-15
- **Agente solicitante:** Claude (sesión Backend, validación con Zod)
- **Descripción:** hoy, si un cliente envía un campo que la API no conoce (p. ej. `{ "title": "x", "dueDat": "2026-12-20" }`), el servidor lo **descarta en silencio**: la tarea se crea sin fecha y nadie se entera. Se proponían dos variantes: (A) rechazar con 400, (B) **avisar y seguir**.
- **En palabras simples:** (B) la petición funciona igual que ahora, pero la respuesta lleva la cabecera `X-Ignored-Fields: dueDat` para que el cliente pueda avisar de la errata.
- **Justificación:** detectar erratas sin romper a ningún cliente. La asignación masiva ya estaba cubierta (los servicios solo leen los campos conocidos).
- **Archivos o módulos afectados:** `backend/src/middlewares/ignoredFields.ts`, rutas de tareas, materias, ajustes, Moodle y revisión, `app.ts` (CORS expone la cabecera); `API_CONTRACT.md` § 1.5; pruebas `ignoredFields.test.ts`.
- **Impacto en frontend:** **ninguno obligatorio**. Si quiere, lee `response.headers.get('X-Ignored-Fields')` en `api/client.ts` y muestra un aviso no bloqueante.
- **Impacto en backend:** una cabecera nueva en la respuesta (aditivo). La variante (A) sigue disponible como interruptor `REJECT_UNKNOWN_FIELDS=true`, apagado.
- **Campos anidados:** también se ignoran e informan; la cabecera usa rutas como `reminderDelivery.extra`. En modo estricto se rechazan.
- **Compatibilidad:** compatible: no cambia códigos ni cuerpos.
- **Corrección (2026-12-15, antes de integrar el PR #28):** la primera versión descartaba bien los campos de primer nivel, pero `settings.reminderDelivery` usaba una validación siempre estricta, así que `{"mode":"fixedTime","time":"09:00","extra":"x"}` respondía `400`, y el aviso solo miraba el primer nivel. Ahora los objetos anidados siguen el mismo criterio: se ignoran y se informan como `reminderDelivery.extra` (y con `REJECT_UNKNOWN_FIELDS=true` se rechazan igual que en el primer nivel).
- **Estado:** aprobado e implementado (2026-12-15, backend), variante (B)
- **Decisión del usuario:** 2026-12-15. Leo: «me parece bien que muestre un aviso sobre campos no permitidos… no debería dejar de funcionar en ambos casos, sino simplemente notificar y permitir la creación de una tarea». Variante (A) descartada por ahora.

### CP-010 — Recordatorio personalizado de una tarea (`reminderAt`) y significado de `reminders`
- **Fecha:** 2026-12-16 (aprobado 2026-12-17)
- **Agente solicitante:** Claude (frontend), a partir de «Traspaso al código: correcciones de diseño v0.5», punto 1 (pantallas 35 y 60)
- **Descripción:** (1) el backend **guarda y devuelve** `reminders`; (2) significado: `null` = usar los ajustes generales, `[]` = sin recordatorio, `[60]` = «1 hora antes»; (3) nuevo `reminderAt: string ISO | null`: día y hora exactos del aviso («Personalizado…»). Si `reminderAt` no es `null`, manda sobre `reminders`.
- **Reglas aprobadas por Leo (2026-12-17):**
  - **Vida del recordatorio:** se guarda mientras la tarea exista y esté pendiente. Al completarse y borrarse a las 24 h (CP-011) se elimina **junto con la tarea**. Desmarcar «completada» antes lo conserva.
  - `reminderAt` **no puede ser anterior a `task.createdAt`** ni **posterior a la fecha límite** (`dueDate` + `dueTime`, o `23:59` si no hay hora, **en `Settings.timezone`**) → `400` con `field: "reminderAt"`. Sin `dueDate` solo aplica `reminderAt >= createdAt`.
  - **Tope de 6 meses:** cada valor de `reminders` es un entero positivo de **hasta 262 800 minutos (6 meses)**, y como máximo 10 valores (`400` con `field: "reminders"`). Sin `dueDate`, `reminderAt` no puede pasar de 6 meses después de `createdAt`.
  - **Sin desfase de zona horaria:** `reminderAt` es un **instante**: el cliente lo envía con zona (`Z` o `±HH:MM`, p. ej. `new Date(...).toISOString()`); un valor sin zona se rechaza con `400` por ambiguo. El servidor lo devuelve siempre en UTC (`...Z`). La fecha límite se interpreta en `Settings.timezone` (§ 3.4), que el cliente puede leer con `GET /api/settings`.
  - Si una edición deja la fecha límite **antes** del `reminderAt` guardado → `400` con `field: "reminderAt"` (no se ajusta en silencio).
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1 y § 3.2; `backend/src/types/index.ts`, esquema Zod, `services/reminder.rules.ts`, repositorios y migración 008.
- **Impacto en frontend:** apagar `PENDING.taskReminders` en `api/pendingBackend.ts` cuando el backend avise en la bitácora; enviar `reminderAt` con zona.
- **Compatibilidad:** compatible (solo añade campos opcionales).
- **Estado:** aprobado e **implementado** (2026-12-17, backend; migración 008)
- **Decisión del usuario:** 2026-12-17. Leo aprobó con regla ampliada: «reminderAt no puede ser anterior a task.createdAt ni posterior a la fecha límite»; recordatorio «hasta 6 meses»; «que no haya desfase en el timezone, tanto el cliente como el servidor pueden leerlo».

### CP-011 — Borrado automático de tareas completadas a las 24 h y métrica «Completado · histórico»
- **Fecha:** 2026-12-16 (aprobado 2026-12-17)
- **Agente solicitante:** Claude (frontend), a partir del traspaso v0.5, punto 8 (decisión de Leo del 15 y 16 de diciembre)
- **Descripción:** (1) trabajo programado **cada hora** que borra las tareas con `completedAt` de hace más de 24 h, solo de la cuenta dueña; (2) contador `completedTotal` por cuenta; (3) `GET /api/stats` → `{ completedTotal, open }`.
- **Condiciones aprobadas por Leo (2026-12-17):**
  - Las completadas duran **24 h desde `completedAt`**. Si es de Moodle, se guarda su **lápida** en `dismissed_external_uids` (la sincronización no la recrea). Sus recordatorios, historial de «Mis cambios» y avisos de Revisión se eliminan con la tarea.
  - `completedTotal` **NO baja** al borrarse por el job **ni al borrarla a mano**; **solo baja si se desmarca** «completada» (antes de las 24 h). Sube al completar. La actualización es **atómica** (en la BD, junto con el cambio de la tarea).
  - `open` = tareas pendientes visibles (no completadas y sin aviso «ya no está en Moodle» abierto).
  - **Migración:** las tareas que ya están completadas reciben `completedAt` = **hora de la migración** (24 h de gracia, nada más) y `completedTotal` arranca con cuántas hay completadas, para que el porcentaje de Inicio no baje.
  - El **job** es un caso de uso (`purgeExpiredCompletedTasks`) separado del temporizador, con reloj inyectado.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 2.1 (`completedAt`) y § 3.9 (`GET /stats`); migración 008; `services/completion.rules.ts`, `services/completedPurge.service.ts`, `jobs/completedPurge.job.ts`.
- **Impacto en frontend:** apagar `PENDING.completedAutoDelete` (nota «se borran solas…») y leer `/stats` para «Completado · histórico»; la interfaz debe **avisar** antes de activarlo.
- **Compatibilidad:** compatible (campos y endpoint nuevos), pero **destructiva**: borra datos de la persona. Aprobada expresamente por Leo.
- **Estado:** aprobado con condiciones e **implementado** (2026-12-17, backend; migración 008, job cada hora, `GET /api/stats`)
- **Decisión del usuario:** 2026-12-17. Leo: «se aprueba el borrado con las condiciones definidas»; «borrar a mano una tarea completada no baja el contador, solo si se desmarca»; «para esta migración asígnales la hora de migración nada más».

### CP-012 — Recuperar contraseña
- **Fecha:** 2026-12-16
- **Agente solicitante:** Claude (frontend), a partir del traspaso v0.5 (pantallas 61–64)
- **Descripción:** `POST /api/auth/password/forgot { email }` → `202` siempre (misma respuesta exista o no la cuenta); `POST /api/auth/password/reset { token, password }` → `204`, o `400` con `code: "token_invalid"` (pantalla 64). Ambos sin sesión. Token aleatorio de 32 bytes, guardado **con hash**, de un solo uso y con caducidad de 30 minutos; al cambiar la contraseña se cierran las demás sesiones; «Reenviar» espera 60 s y la API limita los intentos por correo y por IP.
- **Bloqueo:** necesita un servicio de correo, que `REQUISITOS.md` aplaza, y el hito de autenticación (D-02). Hasta entonces el enlace «¿Olvidaste tu contraseña?» de inicio de sesión sigue desactivado.
- **Impacto en frontend:** pantallas 61–64 **todavía no construidas** (dependen de las de cuenta, 29–32, que tampoco existen).
- **Compatibilidad:** compatible (es nuevo).
- **Estado:** **aplazada** (2026-12-17): se retoma al terminar el hito 4/5 (CP-010, CP-011, «Mis cambios») y la autenticación (D-02). No se implementa ahora.
- **Decisión del usuario:** 2026-12-17. Leo: aplazada hasta terminar este hito y la autenticación.

### CP-013 — Documentos: subir un PDF y extraer su texto por página
- **Fecha:** 2026-12-30
- **Agente solicitante:** Claude, a petición de Leo (eligió «PDFs, con IA» como origen de las tarjetas de repaso)
- **Descripción:** crear la API de Documentos (pantalla 05). La persona sube un PDF, el servidor extrae el texto **de cada página** y lo guarda. No usa IA ni necesita claves.

  | Método y ruta | Entrada | Respuesta |
  |---|---|---|
  | `GET /api/documents` | — | `200` con `Document[]`, del más reciente al más antiguo |
  | `POST /api/documents?title=…&subjectId=…` | El PDF como cuerpo (`Content-Type: application/pdf`) | `201` con `Document` |
  | `PUT /api/documents/:id` | `{ title?, subjectId? }` | `200` con `Document` |
  | `DELETE /api/documents/:id` | — | `204` |

  ```ts
  interface Document {
    id: string
    title: string            // 1–250 caracteres
    subjectId: string | null // null = «Sin materia»
    pageCount: number
    sizeBytes: number
    createdAt: string        // ISO 8601 en UTC
  }
  ```

  Errores (`{ "error": string }`): `400` si no es un PDF, está protegido con contraseña, no tiene texto (escaneado; `REQUISITOS.md` excluye el OCR), supera 100 páginas o la materia no existe; `404` si el documento no existe o es de otra cuenta; `413` si pesa más de 20 MB.
- **Criterios de aceptación:**
  - Dado un PDF de 30 páginas con texto, cuando lo subo a «Redes», entonces aparece en Documentos con su materia y «30 págs».
  - Dado un documento subido, cuando reinicio el servidor con PostgreSQL, entonces sigue en la lista.
  - Caso de error: dado un PDF escaneado, cuando lo subo, entonces veo «No se pudo leer el texto (¿está escaneado?)» y no se guarda nada.
  - Caso de error: dado un archivo `.docx` renombrado a `.pdf`, cuando lo subo, entonces se rechaza: se comprueba el contenido, no el nombre.
  - Dado el id de un documento de otra cuenta, cuando lo pido, edito o borro, entonces recibo `404`.
- **Justificación:** funcional: es la base de las tarjetas (CP-014) y del asistente con citas (hito 12). Técnica:
  - Guardar el texto **por página** permite indicar de qué página sale cada pregunta.
  - El PDF viaja como cuerpo binario, no como `multipart/form-data`: es un solo archivo y así no hace falta otra dependencia (`multer`).
  - La extracción ocurre dentro de la misma petición: con unas 30 páginas no se justifica una cola de trabajos. Por eso no hay estado «Procesando» en la API; el frontend lo muestra mientras espera.
  - **Cambio respecto al `README.md`:** se guarda solo el texto extraído, no el PDF original. Nada de esta versión necesita el archivo, y así se guardan menos datos. Contrapartida: no se podrá abrir el PDF desde la app, y para hacerlo después habría que volver a subirlo.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 1.2, § 3 (sección nueva), § 4, § 6.4 y § 7; `backend/` (migración con `documents` y `document_pages`, ruta, servicio, repositorios y una biblioteca de lectura de PDF; candidata: `unpdf`, licencia MIT, por comprobar en el hito); `frontend/` (`DocumentsPage`).
- **Impacto en frontend:** sustituir `demo/documents.ts` por la API real; subir, renombrar, cambiar de materia y borrar; estados de carga, vacío y error.
- **Impacto en backend:** tablas con `user_id`; límite de 20 MB **solo** en esta ruta (el resto sigue en 100 kB). Al fusionar una materia, sus documentos pasan a la materia destino; al borrarla por cualquier otra vía, quedan «Sin materia».
- **Compatibilidad:** compatible (solo añade).
- **Estado:** pendiente
- **Decisión del usuario:** —

### CP-014 — Tarjetas de repaso generadas con IA desde un documento
- **Fecha:** 2026-12-30
- **Agente solicitante:** Claude, a petición de Leo
- **Descripción:** generar preguntas con respuesta a partir de un documento (CP-013), revisarlas antes de guardarlas y repasarlas de forma espaciada. Se entrega en dos hitos: **A)** generar y aprobar; **B)** repasar.

  | Hito | Método y ruta | Entrada | Respuesta |
  |---|---|---|---|
  | A | `POST /api/documents/:id/flashcards` | `{ count }`, de 5 a 20 | `201` con `Flashcard[]` en `draft` (pueden ser menos de las pedidas) |
  | A | `GET /api/flashcards` | `?status=`, `?subjectId=`, `?documentId=`, `?due=true` | `200` con `Flashcard[]` |
  | A | `PUT /api/flashcards/:id` | `{ question?, answer?, status?: "active" }` | `200` con `Flashcard` |
  | A | `DELETE /api/flashcards/:id` | — | `204` |
  | B | `POST /api/flashcards/:id/review` | `{ knew: boolean }` | `200` con `Flashcard` y su nueva fecha |

  ```ts
  interface Flashcard {
    id: string
    subjectId: string | null
    documentId: string | null // null si se borró el documento
    sourceTitle: string       // título del documento al generarla
    page: number
    question: string
    answer: string
    status: 'draft' | 'active'
    dueOn: string | null      // "AAAA-MM-DD"; null mientras es borrador
    createdAt: string
  }
  ```

  Errores: `400` datos inválidos; `404` no existe o es de otra cuenta; `409` si ya se están generando tarjetas de ese documento o si se repasa un borrador; `429` límite de uso (propio o del proveedor); `502` si el proveedor falla o ninguna pregunta supera la comprobación; `503` si no hay clave configurada.
- **Reglas:**
  - **Aprobar antes de estudiar:** la IA crea borradores. Solo las tarjetas aprobadas (`active`) entran en el repaso, y se pueden editar antes.
  - **Comprobar la fuente:** la IA debe devolver, por cada pregunta, la página y una cita literal. El servidor descarta la tarjeta si la cita no está en esa página. Esto confirma que la fuente existe, **no** que la respuesta sea correcta: por eso hace falta la aprobación.
  - **Espaciado:** al aprobarla, la tarjeta toca hoy. Con «La sabía» vuelve en 1 día, luego en 7 y después cada 30. Con «No la sabía» vuelve mañana y empieza de nuevo. «Hoy» usa `Settings.timezone`.
  - **Borrar un documento** borra sus borradores y conserva las tarjetas aprobadas.
  - **Cambiar de materia** un documento mueve también sus tarjetas. Al borrar o fusionar una materia se aplica lo mismo que a los documentos (CP-013).
  - **Privacidad:** el texto del documento se envía al proveedor **solo** al pulsar «Generar tarjetas». La clave vive en `backend/.env` y no aparece en logs, errores ni respuestas.
- **Criterios de aceptación:**
  - Dado un documento, cuando pido 10 tarjetas, entonces recibo como máximo 10 borradores, cada uno con su página.
  - Dado un borrador, cuando lo edito y lo apruebo, entonces aparece en el repaso de hoy con mi texto.
  - Dada una pregunta cuya cita no está en la página indicada, entonces no se guarda.
  - Dada una tarjeta aprobada hoy, cuando marco «La sabía», entonces vuelve mañana; si mañana vuelvo a acertar, vuelve 7 días después.
  - Dada una tarjeta que ya estaba en 30 días, cuando marco «No la sabía», entonces vuelve mañana.
  - Caso de error: dado que no hay clave de IA, cuando genero, entonces veo un aviso claro y el resto de la app funciona.
  - Caso de error: dado que el proveedor falla, cuando genero, entonces no se guarda ninguna tarjeta y puedo reintentar.
- **Justificación:** funcional: repasar antes de un examen con el material propio. Técnica: un único punto de entrada (`QuestionGenerator`) separa el servicio del proveedor de IA, así las pruebas usan uno falso (sin red ni costo) y cambiar de proveedor no toca el resto. Descartado por ahora: RAG con vectores, porque el texto de un documento de este tamaño cabe en una sola petición.
- **Pendiente de Leo:** proveedor de IA (Gemini gratuito, API de Claude de pago u Ollama local). No bloquea CP-013.
- **Archivos o módulos afectados:** `API_CONTRACT.md` § 3 y § 4; `REQUISITOS.md` (hoy deja «quizzes/flashcards» fuera del MVP) y `PLAN-REDISENO.md` (orden de hitos); `backend/` (migración `flashcards`, rutas, servicio, repositorios, `.env.example`); `frontend/` (pantalla «Repaso», nueva y sin diseño en Figma).
- **Impacto en frontend:** botón «Generar tarjetas» en Documentos, lista de borradores y pantalla «Repaso».
- **Impacto en backend:** generación, comprobación de citas, espaciado y límite de uso por cuenta.
- **Compatibilidad:** compatible (solo añade).
- **Estado:** pendiente
- **Decisión del usuario:** —
