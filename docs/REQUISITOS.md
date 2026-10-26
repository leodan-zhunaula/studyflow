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

## Modelo `Task` (MVP, a confirmar con Leo)
- `id`, `title` (obligatorio), `description` (opcional)
- `subjectId` (llave hacia `Subject`; decisión aprobada: tabla `subjects` en BD y tipo `Subject` + lista en memoria en el frontend)
- `priority`: `low | medium | high`
- `dueDate` (opcional), `completed` (boolean: marca la tarea como hecha desde la interfaz)
- `createdAt`, `updatedAt`

## Materias
Aprobado: tabla `subjects` (`id`, `name`, `color`) con relación uno a muchos hacia `tasks` (`tasks.subject_id`).
Entidad `Subject` con nombre (y color). Las "etiquetas con el nombre de la materia" de Leo son en la práctica la materia: se crea la materia una vez y se asigna al crear la tarea.

### Regla: borrar una materia (etiqueta)
Decisión de Leo: **no se puede borrar una materia que tenga al menos una tarea asociada** (cuentan también las tareas completadas). Así ninguna tarea queda apuntando a una materia que ya no existe.

```
Como estudiante, quiero borrar las materias que ya no uso
sin perder ni dejar "huérfanas" mis tareas.
Criterios de aceptación:
- Dada una materia sin tareas, cuando la borro, entonces desaparece de la lista.
- Dada una materia con al menos una tarea, cuando intento borrarla, entonces
  no se borra y veo un aviso que dice por qué y cuántas tareas tiene.
- El aviso me ofrece dos salidas: reasignar esas tareas a otra materia
  o crear una materia nueva para moverlas; después ya puedo borrar la original.
- Caso de error: dado un id de materia que no existe, cuando intento borrarla,
  entonces recibo un error "no encontrada".
```

Contrato de la API (`DELETE /api/subjects/:id`):
- `204` sin cuerpo si la materia no tenía tareas y se borró.
- `409 Conflict` con `{ "error": "..." }` si tiene tareas; no se borra nada.
- `404` con `{ "error": "..." }` si no existe.

La regla vive en el **backend** (capa de servicios), no solo en la interfaz: el frontend avisa, pero quien decide es la API. Con PostgreSQL se reforzará en la base de datos con la llave foránea `tasks.subject_id ... ON DELETE RESTRICT`.

Pendiente de implementar: hoy `deleteSubject` (`backend/src/services/subject.service.ts`, en la rama `feat/connect-frontend-api`) borra sin revisar las tareas.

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
