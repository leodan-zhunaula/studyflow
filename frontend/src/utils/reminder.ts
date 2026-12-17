import { parseDateKey } from './date'
import { describeDueChoice } from './taskEditor'

// =============================================================================
// Recordatorio de UNA tarea (pantallas 35 y 60) — lógica pura y probada
// =============================================================================
// Cuatro formas de decidir cuándo avisar:
//   default  usar la regla general de Configuración › Notificaciones
//   none     sin recordatorio para esta tarea
//   offset   «1 hora antes», «1 día antes», «2 días antes» (en minutos)
//   custom   un día y una hora exactos (pantalla 60)
//
// Contrato: `Task.reminders` (§ 2.1) guarda las antelaciones en minutos y `null` = usar los ajustes
// generales. «Día y hora exactos» necesita un campo nuevo: se propone `reminderAt` en CP-010; hasta
// que el backend lo apruebe y lo implemente, el recordatorio se queda en el navegador
// (api/taskReminders.ts) y la interfaz lo dice.
// -----------------------------------------------------------------------------

export type ReminderValue =
  | { kind: 'default' }
  | { kind: 'none' }
  | { kind: 'offset'; minutes: number[] }
  | { kind: 'custom'; date: string; time: string }

export const DEFAULT_REMINDER: ReminderValue = { kind: 'default' }

export const REMINDER_PRESETS = {
  hour: [60],
  day: [1440],
  twoDays: [2880],
} as const

// Lo que viaja en `PUT /tasks/:id` cuando el backend lo acepte.
export interface ReminderPayload {
  reminders: number[] | null
  reminderAt: string | null
}

export function reminderToPayload(value: ReminderValue): ReminderPayload {
  switch (value.kind) {
    case 'default':
      return { reminders: null, reminderAt: null }
    case 'none':
      return { reminders: [], reminderAt: null }
    case 'offset':
      return { reminders: value.minutes, reminderAt: null }
    case 'custom':
      // ISO con zona (Z): el backend rechaza un instante sin zona. La del navegador es la de la cuenta (Q-11: useTimezoneSync).
      return { reminders: null, reminderAt: new Date(`${value.date}T${value.time}:00`).toISOString() }
  }
}

// Lee el recordatorio de una tarea que vino de la API.
export function reminderFromTask(task: { reminders?: number[] | null; reminderAt?: string | null }): ReminderValue {
  if (task.reminderAt) {
    const d = new Date(task.reminderAt)
    const pad = (n: number) => String(n).padStart(2, '0')
    return { kind: 'custom', date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
  }
  if (task.reminders === undefined || task.reminders === null) return DEFAULT_REMINDER
  return task.reminders.length === 0 ? { kind: 'none' } : { kind: 'offset', minutes: task.reminders }
}

const sameMinutes = (a: number[], b: readonly number[]) => a.length === b.length && a.every((m, i) => m === b[i])

// Texto del campo («1 hora antes», «Vie 11 dic · 20:00»).
export function describeReminderValue(value: ReminderValue, general: string): string {
  switch (value.kind) {
    case 'default':
      return general
    case 'none':
      return 'Sin recordatorio'
    case 'offset':
      if (sameMinutes(value.minutes, REMINDER_PRESETS.hour)) return '1 hora antes'
      if (sameMinutes(value.minutes, REMINDER_PRESETS.day)) return '1 día antes'
      if (sameMinutes(value.minutes, REMINDER_PRESETS.twoDays)) return '2 días antes'
      return value.minutes.map((m) => (m % 1440 === 0 ? `${m / 1440} d` : m % 60 === 0 ? `${m / 60} h` : `${m} min`)).join(', ') + ' antes'
    case 'custom':
      return describeDueChoice(value.date, value.time === '23:59' ? null : value.time).replace(/ · 23:59$/, ` · ${value.time}`)
  }
}

// Cabecera del selector personalizado: «Avisarme el vie 11 dic · 20:00».
export function describeCustomHeader(date: string, time: string): string {
  const texto = describeDueChoice(date, time).replace(/ · .*$/, '')
  return `Avisarme el ${texto.charAt(0).toLowerCase()}${texto.slice(1)} · ${time}`
}

// El aviso no puede ser posterior a la fecha límite (pantalla 60: error en el campo, no guarda).
// Sin fecha límite no hay nada con lo que compararlo. Una tarea sin hora vence a las 23:59.
export function reminderAfterDue(value: ReminderValue, dueDate: string | null, dueTime: string | null): boolean {
  if (value.kind !== 'custom' || !dueDate) return false
  const aviso = parseDateKey(value.date)
  const [ah, am] = value.time.split(':').map(Number)
  aviso.setHours(ah, am, 0, 0)
  const limite = parseDateKey(dueDate)
  const [lh, lm] = (dueTime ?? '23:59').split(':').map(Number)
  limite.setHours(lh, lm, 0, 0)
  return aviso.getTime() > limite.getTime()
}

export const REMINDER_AFTER_DUE_MESSAGE = 'El aviso no puede ser posterior a la fecha límite.'
export const REMINDER_BEFORE_CREATED_MESSAGE = 'El aviso no puede ser anterior a la fecha en que se creó la tarea.'

// Por qué un aviso «Personalizado» no es válido (CP-010 y regla de Leo, 17 dic). El backend responde
// `400` con `field: "reminderAt"` en los dos casos; aquí se detecta antes para no llegar a ese error.
//   beforeCreated  el aviso cae antes de que la tarea existiera (`createdAt`)
//   afterDue       el aviso cae después de la fecha límite
// `createdAt` es el ISO de la tarea; en una tarea que aún no se guarda se pasa `null` y no se comprueba.
export type ReminderIssue = 'beforeCreated' | 'afterDue'

export function reminderIssue(
  value: ReminderValue,
  limits: { createdAt: string | null; dueDate: string | null; dueTime: string | null },
): ReminderIssue | null {
  if (value.kind !== 'custom') return null
  if (limits.createdAt) {
    const creada = new Date(limits.createdAt).getTime()
    const aviso = new Date(`${value.date}T${value.time}:00`).getTime()
    // Se compara al minuto: el selector no permite segundos y `createdAt` sí los trae.
    if (!Number.isNaN(creada) && aviso < Math.floor(creada / 60000) * 60000) return 'beforeCreated'
  }
  if (reminderAfterDue(value, limits.dueDate, limits.dueTime)) return 'afterDue'
  return null
}

export function reminderIssueMessage(issue: ReminderIssue | null): string {
  if (issue === 'beforeCreated') return REMINDER_BEFORE_CREATED_MESSAGE
  if (issue === 'afterDue') return REMINDER_AFTER_DUE_MESSAGE
  return ''
}

// Valor por defecto al elegir «Personalizado…»: el día anterior a la entrega (o mañana) a las 20:00.
export function defaultCustomReminder(dueDate: string | null, today: string, previousDay: (key: string) => string): ReminderValue {
  const base = dueDate ?? today
  return { kind: 'custom', date: dueDate ? previousDay(base) : base, time: '20:00' }
}
