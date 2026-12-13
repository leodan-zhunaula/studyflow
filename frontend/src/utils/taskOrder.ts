import type { Task } from '../types'

// =============================================================================
// utils/taskOrder.ts — orden por vencimiento (contrato § 6.1)
// =============================================================================
// Primero por fecha; dentro de un mismo día, por hora. Una tarea SIN hora vence
// al final del día, así que va después de las que tienen hora. Sin fecha, al
// final de todo. Función pura: se prueba sin React (taskOrder.test.ts).
// -----------------------------------------------------------------------------
export function compareByDue(a: Pick<Task, 'dueDate' | 'dueTime'>, b: Pick<Task, 'dueDate' | 'dueTime'>): number {
  if (a.dueDate === b.dueDate) {
    if (a.dueTime === b.dueTime) return 0
    if (a.dueTime === null) return 1
    if (b.dueTime === null) return -1
    return a.dueTime.localeCompare(b.dueTime)
  }
  if (a.dueDate === null) return 1
  if (b.dueDate === null) return -1
  return a.dueDate.localeCompare(b.dueDate)
}
