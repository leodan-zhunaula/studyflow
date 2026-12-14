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

// 'HH:MM' en 24 h y hora LOCAL (igual que `dueTime` en la API). Como el texto
// tiene siempre 5 caracteres con ceros a la izquierda, comparar los textos
// equivale a comparar las horas ('09:30' < '21:00').
export function toTimeKey(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

// «Ahora» como dos textos: el día y la hora. Se lee el reloj aquí, en una
// función aparte, para que los componentes no llamen a `new Date()` mientras se
// dibujan (React prefiere que dibujar sea una operación pura).
export function getNow(): { today: string; nowTime: string } {
  const now = new Date()
  return { today: toDateKey(now), nowTime: toTimeKey(now) }
}

// Hora a la que vence una tarea que no tiene hora: el final del día.
export const END_OF_DAY = '23:59'

// ¿Ya pasó el vencimiento? Regla del contrato (§ 5.1): sin hora, la tarea vence
// al FINAL del día, así que no está vencida mientras sea hoy. Con hora, vence
// en cuanto pasa ese minuto. `today` y `nowTime` se reciben como parámetros (en
// vez de leer el reloj aquí) para poder probar la regla con cualquier momento.
export function isPastDue(dueDate: string | null, dueTime: string | null, today: string, nowTime: string): boolean {
  if (!dueDate) return false
  if (dueDate !== today) return dueDate < today
  return dueTime !== null && dueTime < nowTime
}

export function isOverdue(
  dueDate: string | null,
  completed: boolean,
  dueTime: string | null = null,
  now: Date = new Date(),
): boolean {
  if (completed) return false
  return isPastDue(dueDate, dueTime, toDateKey(now), toTimeKey(now))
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

  // Formato tipo "28 oct". Si es de OTRO año se añade el año ("29 feb 2028"):
  // sin él, una entrega de 2028 parecía de este año (auditoría A-09).
  const sameYear = dueDate.slice(0, 4) === today.slice(0, 4)
  return parseDateKey(dueDate).toLocaleDateString(
    'es-ES',
    sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' },
  )
}

// "hoy", "hace 1 día", "hace 2 días": cuánto lleva vencida una tarea (el indicador
// de «Vencida» de Figma: «10 dic · hace 2 días»).
export function describeOverdueAgo(dueDate: string, today: string): string {
  const days = Math.round((parseDateKey(today).getTime() - parseDateKey(dueDate).getTime()) / 86_400_000)
  if (days <= 0) return 'hoy'
  return days === 1 ? 'hace 1 día' : `hace ${days} días`
}

// "21:00" si hay hora; "Fin del día" si no (la tarea vence a las 23:59).
export function formatDueTime(dueTime: string | null): string {
  return dueTime ?? 'Fin del día'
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

// '21:00' en 24 h o '9:00 PM' en 12 h. La API siempre guarda 'HH:MM' de 24 h:
// el formato (ajuste `timeFormat`) solo cambia cómo se MUESTRA.
export function formatTimeOfDay(time: string, format: '24h' | '12h'): string {
  if (format === '24h') return time
  const [hours, minutes] = time.split(':').map(Number)
  const suffix = hours >= 12 ? 'PM' : 'AM'
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`
}

// «Ahora» como Date. Función aparte por la misma razón que getNow(): los componentes no
// llaman a `new Date()` al dibujarse (dibujar debe ser puro); piden la hora por aquí.
export function nowDate(): Date {
  return new Date()
}
