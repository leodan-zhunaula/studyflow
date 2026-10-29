// =============================================================================
// utils/date.ts — Utilidades para cálculo y formato de fechas en StudyFlow
// =============================================================================
// Las fechas límite viajan como texto 'AAAA-MM-DD' (una "clave de día"). Ese
// formato tiene una ventaja: ordenar o comparar los textos da el mismo
// resultado que comparar las fechas ('2026-10-09' < '2026-10-25').
// -----------------------------------------------------------------------------

// Convierte un Date a 'AAAA-MM-DD' usando la hora LOCAL. Ojo: `toISOString()`
// usa UTC, y en Ecuador (UTC-5) a las 21:00 ya devolvería el día siguiente.
export function toDateKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Lo contrario: 'AAAA-MM-DD' → Date a medianoche local.
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Suma (o resta, con negativos) días a una clave. Date corrige solo los
// desbordes: el 31 de octubre + 1 día pasa a ser el 1 de noviembre.
export function addDays(key: string, days: number): string {
  const date = parseDateKey(key)
  date.setDate(date.getDate() + days)
  return toDateKey(date)
}

export function getTodayString(): string {
  return toDateKey(new Date())
}

export function isOverdue(dueDate: string | null, completed: boolean): boolean {
  if (!dueDate || completed) return false
  const today = getTodayString()
  return dueDate < today
}

export function isToday(dueDate: string | null): boolean {
  if (!dueDate) return false
  return dueDate === getTodayString()
}

export function isUpcoming(dueDate: string | null): boolean {
  if (!dueDate) return false
  const today = getTodayString()
  return dueDate > today
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return 'Sin fecha'
  const today = getTodayString()

  if (dueDate === today) return 'Hoy'
  if (dueDate === addDays(today, 1)) return 'Mañana'
  if (dueDate === addDays(today, -1)) return 'Ayer'

  // Formato tipo "28 oct"
  return parseDateKey(dueDate).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

// "domingo, 25 de octubre" — para títulos de un día concreto.
export function formatLongDate(key: string): string {
  return parseDateKey(key).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

// "viernes, 30 de octubre de 2026" — para mostrar la fecha completa de una tarea.
export function formatFullDate(key: string): string {
  return parseDateKey(key).toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

// "28 oct 2026, 21:00" — para marcas de tiempo ISO como createdAt/updatedAt.
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })
}
