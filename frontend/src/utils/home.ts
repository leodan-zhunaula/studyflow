import type { Subject, Task } from '../types'
import { getColumnId } from './board'
import { addDays, formatLongDate } from './date'
import { compareByDue } from './taskOrder'

// =============================================================================
// Reglas de presentación de Inicio (pantalla 01) — lógica pura y probada
// =============================================================================

export interface HomeStats {
  total: number
  pending: number
  overdue: number
  completed: number
  // 0–100; con 0 tareas es 0 (no se divide entre cero).
  completedPercent: number
}

export function computeHomeStats(tasks: Task[], today: string, nowTime: string): HomeStats {
  const total = tasks.length
  const completed = tasks.filter((t) => t.completed).length
  const overdue = tasks.filter((t) => getColumnId(t, today, nowTime) === 'overdue').length
  return {
    total,
    pending: total - completed,
    overdue,
    completed,
    completedPercent: total === 0 ? 0 : Math.round((completed / total) * 100),
  }
}

// Entregas pendientes con fecha, de la más urgente (las vencidas primero) a la más lejana.
export function upcomingDeliveries(tasks: Task[], limit: number): Task[] {
  return tasks
    .filter((t) => !t.completed && t.dueDate !== null)
    .sort(compareByDue)
    .slice(0, limit)
}

// Pendientes que vencen entre hoy y los próximos 6 días («3 entregas esta semana»).
export function countDueThisWeek(tasks: Task[], today: string): number {
  const last = addDays(today, 6)
  return tasks.filter((t) => !t.completed && t.dueDate !== null && t.dueDate >= today && t.dueDate <= last).length
}

export interface SubjectProgress {
  subject: Subject
  done: number
  total: number
  percent: number
}

// Hechas/total por materia, en el orden de las materias. Las materias sin tareas salen con 0/0.
export function subjectProgress(tasks: Task[], subjects: Subject[]): SubjectProgress[] {
  return subjects.map((subject) => {
    const own = tasks.filter((t) => t.subjectId === subject.id)
    const done = own.filter((t) => t.completed).length
    return { subject, done, total: own.length, percent: own.length === 0 ? 0 : Math.round((done / own.length) * 100) }
  })
}

// «Sábado 12 de diciembre · 3 entregas esta semana».
export function describeHomeSubtitle(today: string, dueThisWeek: number): string {
  const date = formatLongDate(today).replace(',', '')
  const text = date.charAt(0).toUpperCase() + date.slice(1)
  const deliveries = dueThisWeek === 0 ? 'sin entregas esta semana' : `${dueThisWeek} ${dueThisWeek === 1 ? 'entrega' : 'entregas'} esta semana`
  return `${text} · ${deliveries}`
}

// -----------------------------------------------------------------------------
// «Completado · histórico» (CP-011). Las completadas se borran 24 h después, así que contarlas entre las
// tareas que hay haría BAJAR el porcentaje sin que la persona haya hecho nada. El backend lleva un contador
// que no baja (`completedTotal`); aquí solo se convierte en lo que muestra la tarjeta.
export interface HistoricProgress {
  completed: number
  total: number
  // 0–100; sin nada que contar es 0 (no se divide entre cero).
  percent: number
}

export function computeHistoricProgress(stats: { completedTotal: number; open: number }): HistoricProgress {
  // Defensa ante datos raros (negativos o decimales): una tarjeta no debe mostrar «-3 %» ni «NaN».
  const completed = Math.max(0, Math.trunc(stats.completedTotal) || 0)
  const open = Math.max(0, Math.trunc(stats.open) || 0)
  const total = completed + open
  return { completed, total, percent: total === 0 ? 0 : Math.round((completed / total) * 100) }
}
