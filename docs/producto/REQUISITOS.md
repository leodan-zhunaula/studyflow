# Requisitos de StudyFlow (v0.4)

Documento vivo: lo refinaremos construyendo.

## Forma de trabajo y criterios de aceptación
Leo (propietario del proyecto) escribe los **criterios de aceptación** de cada hito antes de que los agentes construyan; son la base de la revisión del PR y de las pruebas.

Plantilla (una por funcionalidad):
```
Como <quién>, quiero <qué> para <por qué>.
Criterios de aceptación:
- Dado <contexto>, cuando <acción>, entonces <resultado observable>.
- Caso de error: dado ..., cuando ..., entonces ...
```
Un buen criterio es **específico** (sin "rápido" ni "bonito"), **comprobable** (con una prueba o un paso manual claro) e incluye al menos un caso de error.

## Decisiones tomadas en la entrevista
| Tema | Decisión |
|---|---|
| Usuarios | Uso personal por ahora. **v0.4:** se prepara para otros estudiantes con cuentas individuales en una sola app (ver «Reglas v0.4 · 1»). |
| Idioma | Español |
| Plataforma | Web responsive (escritorio y celular) |
| Materias | Cada tarea pertenece a **una sola** materia o a «Sin materia» (v0.4) |
| Recordatorios | Sobre fechas de vencimiento |
| Documentos | Solo PDF (diapositivas exportadas a PDF), ~30 páginas; **sin OCR** |
| IA | Prioridad 1: responder preguntas **con citas** (documento y página) |
| Presupuesto | Sin presupuesto; Leo tiene suscripción de Claude pero **no API key** |
| Tiempo | ~2 horas por sesión/semana (hitos pequeños) |
| Objetivo | Aprendizaje + portafolio, pero útil para Leo en la práctica |
| Forma de trabajo | **Orquestación:** Leo dirige y revisa; dos agentes construyen en paralelo en ramas con PR hacia `develop`: Claude el frontend y Antigravity el backend (ver `docs/colaboracion/AGENT_RULES.md`). Leo no escribe código: revisa y aprueba, y los agentes preguntan ante cualquier duda o inconsistencia. |
| Infraestructura | Docker y PostgreSQL llegan después de la API REST en memoria, con un ejercicio guiado |
| Plazo | Ninguno |

## Modelo `Task` (MVP)
> **v0.4:** solo el título es obligatorio; materia, prioridad, fecha y hora pasan a ser opcionales (ver «Reglas v0.4 · 3»).

- `id`, `title` (obligatorio), `description` (opcional)
- `subjectId` (llave hacia `Subject`; decisión aprobada: tabla `subjects` en BD y tipo `Subject` + lista en memoria en el frontend)
- `priority`: `low | medium | high`
- `dueDate` (opcional), `completed` (boolean: marca la tarea como hecha desde la interfaz)
- `createdAt`, `updatedAt`
- Para Moodle: `source` (`manual | moodle`) y `externalUid` (UID del evento iCal, único), más `archivedAt` y `confirmedAt` (archivo de revisión, ver abajo).

## Materias
Aprobado: tabla `subjects` (`id`, `name`, `color`) con relación uno a muchos hacia `tasks` (`tasks.subject_id`).
Entidad `Subject` con nombre (y color). Las "etiquetas con el nombre de la materia" de Leo son en la práctica la materia: se crea la materia una vez y se asigna al crear la tarea.

- El **nombre es único** sin distinguir mayúsculas ("Redes" y "redes" son la misma materia): la API responde `409` si se repite.
- El **color se guarda como clave** (`blue`, `emerald`...), no como clases de Tailwind; el frontend decide cómo pintarla.

### Regla: borrar una materia
> **v0.4:** esta regla se reemplaza por la ventana de confirmación con Fusionar / Reasignar / Dejar sin materia / Cancelar (ver «Reglas v0.4 · 4»).

Decisión de Leo: **no se puede borrar una materia que tenga al menos una tarea** (también las completadas), para que ninguna tarea quede apuntando a una materia inexistente.

```
Como estudiante, quiero borrar las materias que ya no uso
sin perder ni dejar "huérfanas" mis tareas.
Criterios de aceptación:
- Dada una materia sin tareas, cuando la borro, entonces desaparece.
- Dada una materia con tareas, cuando intento borrarla, entonces no se borra
  y veo un aviso con cuántas tareas tiene.
- El aviso me deja reasignar esas tareas a otra materia (o crear una nueva);
  después ya puedo borrar la original.
- Caso de error: dado un id que no existe, cuando intento borrarla,
  entonces recibo "no encontrada".
```

API (`DELETE /api/subjects/:id`): `204` si se borra, `409` si tiene tareas, `404` si no existe. En PostgreSQL la refuerza la llave foránea `ON DELETE RESTRICT` (ver `backend/db/schema.sql`).

## Sincronización con Moodle (decisiones de Leo)
> **v0.4:** cambian el disparo (también al abrir la app), el archivo de 2 días (pasa a Revisión con subpestañas y borrado automático opcional, mínimo 3 días), los duplicados y la conservación de completadas. Lo de abajo es lo que está implementado hoy; ver «Reglas v0.4 · 5».

Se dispara **solo con el botón** «Sincronizar ahora» (`POST /api/moodle/sync`). Moodle es la fuente de verdad de lo que importa.

1. **Actualizar:** mismo `external_uid` ⇒ la versión de Moodle reemplaza título, descripción (con el enlace), fecha y materia. Se conservan la **prioridad** y el estado **completada**, que son de Leo. Si nada cambió, no se escribe nada (ni `updated_at`).
2. **No recrear:** una tarea ya importada nunca se crea dos veces, esté pendiente, completada o archivada (solo se actualiza). No se intenta adivinar entregas desde el .ics: el calendario no trae esa información.
3. **Archivar:** una tarea importada que ya no viene en el .ics se archiva (`archived_at`) **solo si su fecha cae dentro de la ventana** del calendario (de la primera a la última fecha de sus eventos). Fuera de la ventana, o sin fecha, no se archiva: puede que el .ics simplemente no cubra ese periodo.
   - Nunca se archivan las manuales (lo garantiza también un `CHECK` en la BD) ni las confirmadas.
   - Calendario vacío o descarga fallida ⇒ no se archiva nada.
   - Las archivadas no salen en lista, Kanban, calendario ni métricas; se ven en «Archivadas» (página de Moodle) con los días de revisión que quedan.
   - Tras **2 días** queda «lista para borrar»; **no se borra sola**.
   - **Confirmar** la saca del archivo y ya no se vuelve a archivar por faltar en el calendario (`confirmed_at`).
   - Si reaparece en el .ics, sale sola del archivo y se actualiza.
4. **Borrar:** al borrar a mano una tarea importada se guarda su UID en `dismissed_external_uids` (una "lápida") y no se vuelve a crear.

API:

| Método y ruta | Respuesta |
|---|---|
| `GET /api/tasks` | `200`; las que «ya no están en Moodle» esperan en Revisión y no salen hasta decidir |
| ~~`GET /api/tasks/archived`~~ | **Retirado** (CP-006 paso B): sustituido por `GET /api/review?type=missing` |
| ~~`POST /api/tasks/:id/confirm`~~ | **Retirado** (CP-006 paso B): sustituido por `POST /api/review/:id/resolve { action: "keep" }` |
| `DELETE /api/tasks/:id` | `204`; si era de Moodle, guarda la lápida |
| `POST /api/moodle/sync` | `200` `{ processed, created, updated, skipped, dismissed, archived, restored, incomplete, subjectsCreated }` |

Calendarios de prueba de cada caso: `backend/fixtures/sync/README.md`.

## Reglas v0.4 (decididas el 12 dic 2026)
Estas reglas **reemplazan** a las anteriores donde se contradicen; cada sección antigua indica qué cambia. Estado de implementación: las secciones 3 y 4 ya están en la **API** (PR #14), pero el **frontend** todavía no las usa; el resto está pendiente. Detalle por funcionalidad en `docs/producto/PROJECT_CONTEXT.md` y orden de trabajo en `docs/producto/PLAN-REDISENO.md`.

### 1. Cuentas: una app, un estudiante por cuenta
StudyFlow es individual hoy, pero se prepara para que la usen otros estudiantes de la universidad.
- **Una sola app desplegada con cuentas individuales**; los datos de cada estudiante están aislados (descartado: que cada estudiante instale su copia).
- Desde ya, el modelo de datos lleva `user_id` en tareas, materias, ajustes, lápidas y huellas, aunque solo exista la cuenta de Leo. Añadirlo después obligaría a migrar todos los datos.
- Autenticación (hito 10): correo + contraseña con hash (bcrypt) y cookie de sesión `httpOnly`. En AWS se puede pasar a Cognito. Futuro: inicio de sesión institucional (SSO).
- Antes de abrirla a otros estudiantes: hablar con TI de la universidad y publicar una política de privacidad (guardamos una credencial de Moodle por estudiante).

```
Como estudiante, quiero que mis datos solo los vea yo.
Criterios de aceptación:
- Dado que inicié sesión, cuando pido mis tareas, entonces solo recibo las de mi cuenta.
- Caso de error: dado el id de una tarea de otra cuenta, cuando la pido o la edito, entonces recibo 404 (no 403, para no revelar que existe).
```

### 2. URL del calendario de Moodle: cifrada y de solo escritura
- La URL (contiene el token personal) se pega en Configuración → Sincronización y se guarda **cifrada** en la BD; la clave de cifrado vive solo en `.env`.
- **Ningún endpoint la devuelve.** La API responde solo `configured: true` y el dominio. No existe un `GET` de la URL: solo sirve como punto de conexión, porque la universidad no permite usar la API de Moodle.
- Nunca aparece en logs, errores ni respuestas (regla que ya se cumple con `MOODLE_ICAL_URL`).

```
Criterios de aceptación:
- Dado que guardo una URL válida, cuando consulto el estado, entonces veo "Conectado" y el dominio, nunca la URL ni el token.
- Dado que pulso "Probar conexión", cuando la descarga funciona, entonces veo cuántos eventos tiene el calendario.
- Caso de error: dada una URL que no es de un calendario .ics, cuando la guardo, entonces veo un error que explica cómo obtener la correcta, y la URL anterior se conserva.
```

### 3. Tareas manuales: solo el título es obligatorio
- Obligatorio: **título**. Opcionales: descripción, fecha, hora, materia y prioridad.
- Sin materia ⇒ **«Sin materia»**: `subject_id` NULL (decidido en el hito 1 del plan; la llave foránea sigue intacta). Tiene filtro propio: `GET /api/tasks?subjectId=none`.
- Sin prioridad ⇒ **Media** por defecto. En Configuración, un toggle **«Calcular prioridad por cercanía de la entrega»** (umbrales a definir en el hito; p. ej. Alta si vence en 2 días o menos).
- **Hora de entrega opcional:** con fecha y sin hora, la tarea **vence al final del día**; si se le pone hora, vence a esa hora. Decidido: `due_date DATE` + `due_time TIME` opcional (migración 002), con un `CHECK` que impide una hora sin fecha. Por qué no `due_at TIMESTAMPTZ`: ver `docs/producto/PLAN-REDISENO.md`, sección 4. En la API: `dueTime: "HH:MM" | null`.

```
Criterios de aceptación:
- Dado solo un título, cuando creo la tarea, entonces se guarda con "Sin materia" y prioridad Media.
- Dada una tarea con fecha de hoy y sin hora, cuando son las 23:00, entonces aún no está vencida.
- Dada una tarea con fecha de hoy a las 10:00, cuando son las 10:01, entonces aparece como vencida.
- Caso de error: dado un título vacío o solo espacios, cuando la creo, entonces la app lo impide con un mensaje.
```

### 4. Borrar una materia con tareas
Reemplaza la regla de "no se puede borrar". Al intentar borrarla aparece una ventana de confirmación que explica el problema (las tareas quedarían sin materia) y ofrece:
1. **Fusionar con otra materia:** mueve todas las tareas a otra materia y borra esta.
2. **Reasignar tarea por tarea.**
3. **Borrar la materia y dejar sus tareas «Sin materia».**
4. **Cancelar.**

Si la materia venía de Moodle, se **recuerda su código de curso** y el estudiante elige qué pasará en las próximas sincronizaciones:
- **Asignar automáticamente** las tareas de ese curso a la materia con la que la fusionó (o a «Sin materia»), sin recrearla; o
- **Volver a crear** la materia al importar.

API (hecha): `DELETE /api/subjects/:id` → `409` si tiene tareas; `?tasks=merge&into=<id>` las mueve a otra materia y la borra; `?tasks=unassign` las deja «Sin materia» y la borra. Reasignar tarea por tarea es `PUT /api/tasks/:id`. Lo de recordar el código de curso de Moodle queda para el hito de Revisión.

```
Criterios de aceptación:
- Dada una materia con 3 tareas, cuando la fusiono con "Redes", entonces las 3 pasan a "Redes" y la materia desaparece.
- Dada una materia de Moodle fusionada con "asignar automáticamente", cuando sincronizo, entonces sus tareas nuevas llegan a la materia destino y la borrada no reaparece.
- Caso de error: dado que cancelo, entonces no cambia nada.
```

### 5. Sincronización con Moodle
**Moodle es la fuente de verdad.** La tarea se importa fiel a como llega (título, descripción, fecha y hora, curso); la app solo limpia, organiza y muestra los datos.
- **Sin archivos adjuntos:** el `.ics` de Moodle no trae archivos. Los enlaces de la descripción se muestran como **enlaces clicables**.
- **Cuándo:** al abrir la app (toggle en Configuración, activado por defecto) y con el botón «Sincronizar ahora». Tras el despliegue: opción «cada X horas».
- **Cambios del estudiante en una tarea importada:** la descripción de Moodle no se toca. Debajo va un bloque **desplegable «Mis cambios»** con el historial de lo que el estudiante modificó y el botón **«Volver a mi versión»**. Si vuelve a su versión, se mantiene hasta que Moodle cambie de nuevo esa tarea. Solo se avisa cuando cambia **lo que envía Moodle** respecto a la última copia guardada.
- **Completadas:** una tarea completada **sigue completada** aunque Moodle cambie su fecha, hora u otros datos. Se avisa al estudiante del cambio y se recomienda revisarla en el campus.

#### Filtro de duplicados (antes de mostrar nada)
1. **UID** del evento (`external_uid`): si ya existe, es la misma tarea.
2. **Huella exacta:** título normalizado (minúsculas, sin tildes, signos ni espacios repetidos) + materia + fecha. Si coincide con otra tarea, se descarta sola y no llega al estudiante.
3. **Similitud:** si título y descripción se parecen en un **80 % o más** (p. ej. `pg_trgm` en PostgreSQL), va a Revisión como «Posible duplicado».

#### Revisión (página Moodle del sidebar)
Una sección con **subpestañas**, con el contador en el ítem Moodle del sidebar:
| Subpestaña | Cuándo llega una tarea | Acciones |
|---|---|---|
| **Ya no está en Moodle** | Ya no viene en el calendario (borrada u oculta: el `.ics` no las distingue). Se recomienda revisarla en el campus. | Conservar · Descartar |
| **Posible duplicado** | Similitud ≥ 80 % con otra tarea | Mantener ambas · Quedarme con una |
| **Cambió en Moodle** | Moodle modificó una tarea que el estudiante había editado o completado | Aceptar lo de Moodle · Volver a mi versión |
| **Materias** | Materia nueva de Moodle (se crea con el código del curso para que el estudiante le ponga nombre, que se guarda en la BD) o materia que coincide con una existente | Poner nombre · Fusionar · Mantener separadas |

- **Conservar** la convierte en tarea normal **sin vínculo con Moodle**, pero guarda su **UID original**. Si en otra sincronización reaparece, no se duplica: llega a Revisión como «Volvió a Moodle» (vincular de nuevo o mantener separada).
- **Descartar** la borra y guarda la lápida: no se vuelve a importar.
- **Borrado automático** (solo para «Ya no está en Moodle»). Dos modos en Configuración:
  - «Mantener hasta que yo revise» (por defecto): nunca se borra sola.
  - «Borrar automáticamente a los N días»: N configurable, **mínimo 3**.
  Los duplicados, los cambios y las materias **nunca** se borran solos.
- **Materias de otras carreras:** los nombres por código de curso pasan de `MOODLE_COURSE_NAMES` (`.env`) a la BD, por estudiante.

```
Criterios de aceptación:
- Dado un evento con el mismo UID, cuando sincronizo, entonces no se crea una tarea nueva.
- Dado un evento con otro UID pero la misma huella que una tarea existente, cuando sincronizo, entonces no aparece en ninguna parte.
- Dada una tarea importada que ya no viene en el calendario, cuando sincronizo, entonces aparece en "Ya no está en Moodle" y no en la lista.
- Dado el modo "Borrar a los 3 días", cuando pasan 3 días sin revisarla, entonces se borra y no vuelve a importarse.
- Dada una tarea conservada, cuando su evento reaparece en Moodle, entonces llega a Revisión como "Volvió a Moodle" y no se duplica.
- Dada una tarea completada cuyo plazo amplía el profesor, cuando sincronizo, entonces sigue completada y recibo un aviso del cambio.
- Caso de error: dado que la descarga falla, cuando sincronizo, entonces no se archiva ni se borra nada y veo un error que nunca muestra la URL.
```

### 6. Borrar todos mis datos
Decisión individual del estudiante: borra solo los datos de **su cuenta**. Ventana de confirmación que pide **la contraseña de la cuenta** (cambio del diseño en Figma: antes era la palabra BORRAR) y la opción de **exportar antes** (JSON con tareas y materias, sin la URL de Moodle).

## Requisitos funcionales del MVP
1. Crear, listar, editar, completar y borrar tareas.
2. Crear y administrar materias; asignar una a cada tarea.
3. Filtrar y ordenar por materia, fecha, prioridad y estado.
4. Resaltar tareas vencidas y próximas a vencer (recordatorio **dentro de la app**).
5. Subir PDFs asociados a una materia.
6. Preguntar a la IA sobre los PDFs de una materia y recibir respuesta con citas (documento + página), indicando cuando no hay evidencia.

## Fuera del MVP (después)
Notificaciones push/correo, subtareas, tareas recurrentes, OCR, PowerPoint nativo, quizzes/flashcards/exámenes, plan de estudio sugerido, seguimiento de sesiones. (Multiusuario sale de esta lista en v0.4: se prepara desde ya.)

## Requisitos no funcionales
- Responsive y usable en celular.
- Validación de entradas en frontend y backend; errores claros.
- Pruebas automatizadas de la lógica principal.
- Secretos fuera del repo.
- Costo cero o mínimo durante el desarrollo.

## Requisitos de UI/UX
Usamos las heurísticas de Nielsen y los principios de la Gestalt como lista de revisión al terminar cada pantalla.

### Heurísticas de usabilidad de Nielsen
1. **Visibilidad del estado:** mostrar cargando, guardado y errores; marcar visualmente tareas completadas, vencidas y próximas.
2. **Lenguaje del usuario:** textos en español cotidiano ("Fecha límite", "Materia"), sin jerga técnica.
3. **Control y libertad:** poder cancelar la edición, deshacer el borrado (o confirmarlo) y salir de cualquier formulario.
4. **Consistencia y estándares:** mismos botones, colores e iconos para la misma acción en toda la app.
5. **Prevención de errores:** validar antes de enviar, deshabilitar acciones no válidas, confirmar acciones destructivas.
6. **Reconocer antes que recordar:** materias en lista desplegable con su color, no escritas a mano.
7. **Flexibilidad y eficiencia:** atajos simples (Enter para crear, filtros guardados) sin complicar a quien empieza.
8. **Diseño estético y minimalista:** solo la información necesaria en cada vista.
9. **Ayudar con los errores:** mensajes claros que digan qué pasó y cómo corregirlo.
10. **Ayuda y documentación:** textos de ayuda breves y estados vacíos que expliquen qué hacer ("Aún no tienes tareas: crea la primera").

### Principios de la Gestalt
- **Proximidad:** agrupar juntos los campos y acciones relacionados; tareas agrupadas por materia en el dashboard.
- **Similitud:** elementos del mismo tipo con el mismo aspecto (todas las tareas con la misma estructura; un color por materia).
- **Continuidad:** alineaciones claras en listas y formularios para guiar la lectura.
- **Cierre y región común:** tarjetas con borde o fondo para delimitar cada tarea sin saturar de líneas.
- **Figura y fondo:** el contenido principal destaca sobre el fondo; los modales atenúan lo demás.
- **Jerarquía visual (énfasis):** prioridad alta y tareas vencidas llaman más la atención que el resto.

### Responsive y accesibilidad básica
- Diseño *mobile first*; áreas táctiles cómodas (mínimo ~44 px).
- Contraste suficiente; no depender solo del color (acompañar con texto o icono, p. ej. prioridad e "Vencida").
- Formularios con etiquetas visibles y navegables con teclado.

## Criterios de aceptación de ejemplo (a refinar por Leo en cada hito)
- Si creo una tarea sin título, la app me lo impide con un mensaje.
- Una tarea con fecha pasada y sin completar aparece marcada como vencida.
- Al preguntar algo que no está en los PDFs, la IA dice que no lo encuentra en el material, sin inventar.
- Cada afirmación de la IA indica de qué documento y página viene.

## Riesgos y preguntas abiertas
- **IA sin API key:** la suscripción de Claude/ChatGPT **no incluye** acceso a la API (se factura aparte). Opciones: (a) nivel gratuito de un proveedor como Google Gemini, con límites; (b) modelo local con Ollama (gratis, requiere buena RAM); (c) pagar poco crédito de API (RAG con pocos PDFs cuesta céntimos). Se decide al llegar a la fase 8; las fases anteriores no dependen de esto.
- **Recordatorios fuera de la app** requerirían un proceso en segundo plano o servicio de correo; se posterga. Diseño v0.4: preferencia «Solo dentro de la app» / «Dentro y fuera» (navegador ahora; correo y móvil después).
- Varios usuarios: decidido en v0.4 (`user_id` en cada tabla desde ya, autenticación en el hito 10).
- Pendiente de decidir: librería de componentes del frontend (¿Material Design?) antes de rehacer la interfaz.
