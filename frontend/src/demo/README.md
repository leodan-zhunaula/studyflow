# Datos de ejemplo (demo)

Los archivos de esta carpeta contienen datos ficticios y no llaman a la API. Se usan únicamente en pantallas cuya función todavía no está integrada. Tareas, materias, ajustes, conexión con Moodle y Revisión usan la API real a través de `src/api/`.

| Archivo | Pantalla | Estado de integración |
|---|---|---|
| `documents.ts` | 05 Documentos | API de documentos (fuera del MVP) |
| `assistant.ts` | 06 Asistente IA y tarjeta «Pregunta a tus apuntes» de 01 | API del asistente (fuera del MVP) |
| `notifications.ts` | 41 Centro de notificaciones | `GET /api/notifications` (no existe en el contrato) |
| `myChanges.ts` | 26 Tarea importada › «Mis cambios» | `GET /tasks/:id/changes`, `POST /tasks/:id/revert` (hito 5, backend) |
