# Datos de ejemplo (demo)

Los archivos de esta carpeta contienen datos ficticios y no llaman a la API. Se usan únicamente en pantallas cuya función todavía no está integrada. Tareas, materias, ajustes, conexión con Moodle y Revisión usan la API real a través de `src/api/`.

| Archivo | Pantalla | Estado de integración |
|---|---|---|
| `documents.ts` | Documentos | Demo; API de documentos pendiente |
| `assistant.ts` | Asistente IA y tarjeta «Pregunta a tus apuntes» | Demo; API del asistente pendiente |
| `notifications.ts` | Centro de notificaciones | Demo; API de notificaciones pendiente |
| `subjectsReview.ts` | Revisión › Materias | Demo aún sin conectar. El backend ya implementa el tipo `subject` en `/review` y las rutas `/moodle/courses` |
| `myChanges.ts` | Tarea importada › «Mis cambios» | Demo; `/tasks/:id/changes` y `/tasks/:id/revert` aún no están implementados |
