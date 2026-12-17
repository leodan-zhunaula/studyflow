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
  // Contrato § 2.7 y § 3.2. Hito 5. INTEGRADO el 17 dic (backend en develop): GET /tasks/:id/changes y
  // POST /tasks/:id/revert. La interfaz ya habla con la API real.
  taskChanges: false,
  // Contrato § 2.8 y § 3.7. Hito 6: GET /notifications, PATCH /notifications/:id/read,
  // POST /notifications/read-all. Sigue SIN existir en el backend: se usa el ejemplo.
  notifications: true,
  // Contrato § 2.1 (CP-010). INTEGRADO el 17 dic: `PUT /tasks/:id` guarda y devuelve `reminders` y
  // `reminderAt`. El recordatorio de cada tarea ya vive en el servidor, no en el navegador.
  taskReminders: false,
  // Contrato § 3.2 (CP-011). INTEGRADO el 17 dic: el backend borra las completadas a las 24 h y sirve
  // `GET /stats`. Por eso la nota al pie de «Completadas» ya se muestra: ahora es verdad.
  completedAutoDelete: false,
} as const

// Texto corto para el aviso de «datos de ejemplo» de cada pantalla.
export const PENDING_NOTICE = 'Datos de ejemplo: el backend aún no sirve este endpoint del contrato.'

// Simula la espera de una petición, para que los estados de carga se vean y se puedan probar.
export function fakeDelay<T>(value: T, ms = 300): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}
