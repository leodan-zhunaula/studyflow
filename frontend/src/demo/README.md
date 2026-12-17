# Datos de ejemplo (demo)

Los archivos de esta carpeta contienen datos ficticios y no llaman a la API. Se usan únicamente en pantallas cuya función todavía no está integrada. Tareas, materias, ajustes, conexión con Moodle y Revisión usan la API real a través de `src/api/`.

| Archivo | Pantalla | Estado de integración |
|---|---|---|
| `documents.ts` | 05 Documentos | API de documentos (fuera del MVP) |
| `assistant.ts` | 06 Asistente IA y tarjeta «Pregunta a tus apuntes» de 01 | API del asistente (fuera del MVP) |

Las pantallas de **notificaciones** y de **«Mis cambios»** no leen de esta carpeta: usan `src/api/notifications.ts` y `src/api/taskChanges.ts`, que tienen la llamada real y un ejemplo con la forma del contrato (ver `src/api/pendingBackend.ts`). **«Mis cambios» ya usa la API real** (`PENDING.taskChanges = false`, desde el 2026-12-17; su ejemplo queda solo para pruebas). Las **notificaciones** siguen con el ejemplo (`PENDING.notifications = true`) hasta que el backend implemente el hito 6.
