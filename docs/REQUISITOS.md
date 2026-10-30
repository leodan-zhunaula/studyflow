# Requisitos de StudyFlow (v0.3)

Documento vivo: lo refinaremos construyendo.

## Forma de trabajo y criterios de aceptación
Leo escribe los **criterios de aceptación** de cada hito antes de que Claude construya; son la base de la revisión del PR y de las pruebas.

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
| Usuarios | Uso personal por ahora. Otros estudiantes: posibilidad futura (pensar en datos por usuario desde el diseño de BD, sin implementar cuentas aún). |
| Idioma | Español |
| Plataforma | Web responsive (escritorio y celular) |
| Materias | Cada tarea pertenece a **una sola** materia |
| Recordatorios | Sobre fechas de vencimiento |
| Documentos | Solo PDF (diapositivas exportadas a PDF), ~30 páginas; **sin OCR** |
| IA | Prioridad 1: responder preguntas **con citas** (documento y página) |
| Presupuesto | Sin presupuesto; Leo tiene suscripción de Claude pero **no API key** |
| Tiempo | ~2 horas por sesión/semana (hitos pequeños) |
| Objetivo | Aprendizaje + portafolio, pero útil para Leo en la práctica |
| Forma de trabajo | **Orquestación:** Leo dirige y revisa; Claude construye, prueba y optimiza en ramas con PR. Leo escribe una parte de cada hito y Claude la revisa. |
| Infraestructura | Docker y PostgreSQL llegan después de la API REST en memoria, con un ejercicio guiado |
| Plazo | Ninguno |

## Modelo `Task` (MVP)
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
| `GET /api/tasks` | `200`, sin las archivadas |
| `GET /api/tasks/archived` | `200`, archivadas con `deletableAt` y `readyToDelete` |
| `POST /api/tasks/:id/confirm` | `200` con la tarea; `404` si no existe; `409` si no está archivada |
| `DELETE /api/tasks/:id` | `204`; si era de Moodle, guarda la lápida |
| `POST /api/moodle/sync` | `200` `{ processed, created, updated, skipped, dismissed, archived, restored, incomplete, subjectsCreated }` |

Calendarios de prueba de cada caso: `backend/fixtures/sync/README.md`.

## Requisitos funcionales del MVP
1. Crear, listar, editar, completar y borrar tareas.
2. Crear y administrar materias; asignar una a cada tarea.
3. Filtrar y ordenar por materia, fecha, prioridad y estado.
4. Resaltar tareas vencidas y próximas a vencer (recordatorio **dentro de la app**).
5. Subir PDFs asociados a una materia.
6. Preguntar a la IA sobre los PDFs de una materia y recibir respuesta con citas (documento + página), indicando cuando no hay evidencia.

## Fuera del MVP (después)
Notificaciones push/correo, subtareas, tareas recurrentes, OCR, PowerPoint nativo, quizzes/flashcards/exámenes, plan de estudio sugerido, seguimiento de sesiones, multiusuario.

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
- **Recordatorios fuera de la app** requerirían un proceso en segundo plano o servicio de correo; se posterga.
- Si algún día hay varios usuarios, hará falta autenticación y `userId` en cada tabla.
