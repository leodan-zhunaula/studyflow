# Datos de ejemplo (demo)

Todo lo de esta carpeta es **ficticio** y existe solo para dejar las pantallas del diseño de Figma construidas
mientras el backend no tiene la función. **No hablan con la API.** Cada pantalla que los usa muestra un aviso
«Datos de ejemplo» y se retira cuando llegue el contrato real:

| Archivo | Pantalla Figma | Sustituye cuando exista |
|---|---|---|
| `documents.ts` | 05 Documentos | API de documentos (fuera del MVP) |
| `assistant.ts` | 06 Asistente IA y tarjeta «Pregunta a tus apuntes» de 01 | API del asistente (fuera del MVP) |
| `notifications.ts` | 41 Centro de notificaciones | `GET /api/notifications` (no existe en el contrato) |
| `subjectsReview.ts` | 25 Revisión › Materias | tipo `subject` en `GET /review` y `GET/PUT /moodle/courses` (hito 4, backend) |
| `myChanges.ts` | 26 Tarea importada › «Mis cambios» | `GET /tasks/:id/changes`, `POST /tasks/:id/revert` (hito 5, backend) |
