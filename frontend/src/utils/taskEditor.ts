import type { Priority } from '../types'
import { addDays, parseDateKey } from './date'
import { PRIORITY_CONFIG } from './priorityStyles'

// =============================================================================
// Reglas del editor de tarea (pantallas 10, 11, 12 y 35) — lógica pura y probada
// =============================================================================

// Atajos de fecha del selector: «Hoy», «Mañana» y «Próxima semana» (el lunes siguiente).
export function nextMonday(today: string): string {
  const day = parseDateKey(today).getDay() // 0 = domingo … 6 = sábado
  const ahead = ((8 - day) % 7) || 7
  return addDays(today, ahead)
}

// «Sáb 12 dic · 23:59» (sin hora = fin del día) o «Sin fecha».
export function describeDueChoice(dueDate: string | null, dueTime: string | null): string {
  if (!dueDate) return 'Sin fecha'
  const text = parseDateKey(dueDate)
    .toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(/\./g, '')
    .replace(',', '')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} · ${dueTime ?? '23:59'}`
}

// Hora escrita a mano → 'HH:MM' válida o null. Acepta «8:30», «08:30» y «0830».
export function parseTimeInput(raw: string): string | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(raw.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

export const TIME_SUGGESTIONS = ['08:00', '12:00', '18:00', '23:00', '23:59']

// Recordatorio de una tarea (pantalla 35). El contrato todavía no lo guarda por tarea:
// la interfaz lo muestra pero no se envía a la API (ver nota en pantalla).
export type ReminderChoice = 'default' | 'hour' | 'day' | 'two-days' | 'custom' | 'none'

export const REMINDER_OPTIONS: Array<{ id: ReminderChoice; label: string; hint?: string }> = [
  { id: 'default', label: 'Usar el general' },
  { id: 'hour', label: '1 hora antes' },
  { id: 'day', label: '1 día antes a las 20:00' },
  { id: 'two-days', label: '2 días antes' },
  { id: 'custom', label: 'Personalizado…', hint: 'Día y hora exactos' },
  { id: 'none', label: 'Sin recordatorio' },
]

export function describeReminder(choice: ReminderChoice, generalLabel: string): string {
  switch (choice) {
    case 'default':
      return generalLabel
    case 'hour':
      return '1 hora antes'
    case 'day':
      return '1 día antes · 20:00'
    case 'two-days':
      return '2 días antes'
    case 'custom':
      return 'Personalizado'
    case 'none':
      return 'Sin recordatorio'
  }
}

// Filtra materias por lo escrito (sin distinguir mayúsculas ni tildes).
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}
export function filterSubjects<T extends { name: string }>(subjects: T[], query: string): T[] {
  const q = fold(query.trim())
  return q ? subjects.filter((s) => fold(s.name).includes(q)) : subjects
}

// ¿Ya existe una materia con exactamente ese nombre? (no se ofrece «Crear» si existe)
export function subjectNameExists(subjects: Array<{ name: string }>, name: string): boolean {
  const q = fold(name.trim())
  return subjects.some((s) => fold(s.name) === q)
}

// Opciones del selector de prioridad (de mayor a menor), con el punto de color de Figma.
export const PRIORITY_OPTIONS: Array<{ id: Priority; label: string; dot: string }> = (['high', 'medium', 'low'] as Priority[]).map((p) => ({
  id: p,
  label: PRIORITY_CONFIG[p].label,
  dot: PRIORITY_CONFIG[p].dotClass,
}))
