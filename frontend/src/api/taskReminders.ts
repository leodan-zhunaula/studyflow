import { PENDING } from './pendingBackend'
import { reminderFromTask, reminderToPayload, type ReminderPayload, type ReminderValue, DEFAULT_REMINDER } from '../utils/reminder'
import type { Task } from '../types'

// =============================================================================
// api/taskReminders.ts — recordatorio de cada tarea (pantallas 35 y 60)
// =============================================================================
// Dos caminos, como el resto de adaptadores pendientes (ver api/pendingBackend.ts):
//   · backend listo (PENDING.taskReminders = false): el recordatorio viaja DENTRO de `PUT /tasks/:id`
//     (campos `reminders` y `reminderAt`) y se lee de la propia tarea.
//   · backend pendiente (hoy): se guarda en el navegador, por tarea, para poder construir y probar la
//     pantalla. NO es persistencia real: se pierde al cambiar de navegador o borrar los datos del sitio.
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

// Guarda el recordatorio. Devuelve lo que hay que AÑADIR al cuerpo del PUT (vacío mientras el backend
// no lo acepte, para no mandar campos que ignora).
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

// Al borrar una tarea se limpia su recordatorio local.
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
