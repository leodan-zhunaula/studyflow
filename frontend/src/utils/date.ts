// =============================================================================
// utils/date.ts — Utilidades para cálculo y formato de fechas en StudyFlow
// =============================================================================

export function getTodayString(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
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

  // Calcular diferencia en días
  const [y, m, d] = dueDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)

  const dueTime = new Date(y, m - 1, d).getTime()
  const todayTime = new Date(ty, tm - 1, td).getTime()
  const diffDays = Math.round((dueTime - todayTime) / (1000 * 60 * 60 * 24))

  if (diffDays === 1) return 'Mañana'
  if (diffDays === -1) return 'Ayer'

  // Formato tipo "28 oct"
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}
