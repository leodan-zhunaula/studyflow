import { PENDING } from './pendingBackend'
import { reminderFromTask, reminderToPayload, type ReminderPayload, type ReminderValue, DEFAULT_REMINDER } from '../utils/reminder'
import type { Task } from '../types'

// =============================================================================
// api/taskReminders.ts — recordatorio de cada tarea (pantallas 35 y 60)
// =============================================================================
// Dos caminos, como el resto de adaptadores (ver api/pendingBackend.ts):
//   · ACTUAL (PENDING.taskReminders = false, desde el 2026-12-17, CP-010): el recordatorio viaja DENTRO de
//     `PUT /tasks/:id` (campos `reminders` y `reminderAt`, este último siempre con zona) y se lee de la propia
//     tarea. El servidor lo guarda; el navegador no guarda nada.
//   · de respaldo (PENDING.taskReminders = true): se guarda en el navegador, por tarea (localStorage). NO es
//     persistencia real: se pierde al cambiar de navegador o borrar los datos del sitio. Hoy no se usa.
// -----------------------------------------------------------------------------

const STORAGE_KEY = 'studyflow.taskReminders'

function readAll(): Record<string, ReminderValue> {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

// Recordatorio actual de la tarea.
export function loadReminder(task: Task): ReminderValue {
  if (!PENDING.taskReminders) return reminderFromTask(task)
  return readAll()[task.id] ?? DEFAULT_REMINDER
}

// Prepara el recordatorio. Con el backend integrado devuelve `reminders` y `reminderAt` para AÑADIRLOS al cuerpo
// del PUT. Solo en el camino de respaldo (bandera encendida) lo guarda en el navegador y devuelve `{}`.
export function saveReminder(taskId: string, value: ReminderValue): Partial<ReminderPayload> {
  if (!PENDING.taskReminders) return reminderToPayload(value)
  try {
    const all = readAll()
    if (value.kind === 'default') delete all[taskId]
    else all[taskId] = value
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Sin almacenamiento: el cambio vale para esta sesión, pero no se recuerda (igual que el tema).
  }
  return {}
}

// Al borrar una tarea se limpia su recordatorio local (solo existe en el camino de respaldo; con el backend
// integrado el servidor lo elimina junto con la tarea).
export function forgetReminder(taskId: string): void {
  if (!PENDING.taskReminders) return
  try {
    const all = readAll()
    delete all[taskId]
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // nada que hacer
  }
}
