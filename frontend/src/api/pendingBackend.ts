// =============================================================================
// api/pendingBackend.ts — endpoints del contrato que el backend TODAVÍA no implementa
// =============================================================================
// El contrato (docs/api/API_CONTRACT.md) ya describe estos endpoints, pero el backend aún no
// los sirve. Para que las pantallas se puedan construir y probar igual, cada módulo de `api/`
// tiene DOS caminos: la llamada real y una respuesta de ejemplo con la MISMA forma. Mientras
// la bandera esté en `true` se usa el ejemplo y la pantalla lo dice.
//
// CUANDO EL BACKEND LOS IMPLEMENTE: poner la bandera en `false` (una línea por función). No
// hay que tocar las pantallas ni los hooks, porque ya hablan con el módulo de `api/`.
//
// Reglas que esto cumple (CLAUDE.md § 4): no se inventa ningún endpoint —todos están en el
// contrato—, el modo de ejemplo se distingue a simple vista y el bloqueo queda explícito.
// -----------------------------------------------------------------------------

export const PENDING = {
  // Contrato § 2.7 y § 3.2. Hito 5: GET /tasks/:id/changes y POST /tasks/:id/revert.
  taskChanges: true,
  // Contrato § 2.8 y § 3.7. Hito 6: GET /notifications, PATCH /notifications/:id/read,
  // POST /notifications/read-all.
  notifications: true,
  // Contrato § 2.1: `Task.reminders` (NUEVO) y `reminderAt` (propuesta CP-010). El backend aún los
  // IGNORA (responde con X-Ignored-Fields). Mientras sea true, el recordatorio de cada tarea se
  // guarda solo en este navegador (api/taskReminders.ts) y la pantalla lo dice.
  taskReminders: true,
  // Decisión de Leo (15 dic): las tareas completadas se borran 24 h después de completarse. Es un trabajo
  // programado del BACKEND que aún no existe. Mientras sea true, la nota al pie de «Completadas» NO se
  // muestra: decirlo sin que ocurra sería engañar a la persona.
  completedAutoDelete: true,
} as const

// Texto corto para el aviso de «datos de ejemplo» de cada pantalla.
export const PENDING_NOTICE = 'Datos de ejemplo: el backend aún no sirve este endpoint del contrato.'

// Simula la espera de una petición, para que los estados de carga se vean y se puedan probar.
export function fakeDelay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}
