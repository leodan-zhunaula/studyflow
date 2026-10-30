import type { ArchivedTask } from '../types'

// =============================================================================
// utils/archive.ts — Texto del plazo de una tarea archivada
// =============================================================================
// Función PURA: recibe `now` en vez de leer el reloj, así se prueba con
// fechas fijas (justo antes y justo después del plazo).
// -----------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000

export function describeDeadline(task: Pick<ArchivedTask, 'deletableAt' | 'readyToDelete'>, now: Date): string {
  if (task.readyToDelete) return 'Lista para borrar'
  // Redondeamos HACIA ARRIBA: con 1 día y 3 horas por delante quedan "2 días";
  // decir "1" haría pensar que mañana ya se puede borrar.
  const days = Math.max(1, Math.ceil((new Date(task.deletableAt).getTime() - now.getTime()) / DAY_MS))
  return days === 1 ? 'Queda 1 día de revisión' : `Quedan ${days} días de revisión`
}
