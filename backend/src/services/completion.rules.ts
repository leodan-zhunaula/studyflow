// =============================================================================
// services/completion.rules.ts — Reglas PURAS de «completada» y borrado a las 24 h (CP-011)
// =============================================================================
// Una tarea completada vive 24 h desde `completedAt` y luego la borra un trabajo programado.
// Aquí solo hay cálculos con fechas: el reloj llega por parámetro (`now`), nunca se lee aquí.
// -----------------------------------------------------------------------------

export const COMPLETED_RETENTION_MS = 24 * 60 * 60 * 1000

// Qué cambia en una tarea al marcarla o desmarcarla. Marcarla estando ya completada NO mueve la fecha.
export function completionPatch(wasCompleted: boolean, willBeCompleted: boolean, now: Date): { completed: boolean; completedAt?: string | null } {
  if (!willBeCompleted) return { completed: false, completedAt: null }
  // Ya estaba completada: no se toca `completedAt` (si no, marcarla otra vez prolongaría su vida).
  return wasCompleted ? { completed: true } : { completed: true, completedAt: now.toISOString() }
}

// Instante límite: se borran las completadas con `completedAt` ESTRICTAMENTE anterior a este.
export function purgeCutoff(now: Date): Date {
  return new Date(now.getTime() - COMPLETED_RETENTION_MS)
}

// ¿Venció el plazo de 24 h? Con exactamente 24 h todavía NO (el borde es «más de 24 h»).
export function isExpiredCompleted(completedAt: string | null, now: Date): boolean {
  if (completedAt === null) return false
  return new Date(completedAt).getTime() < purgeCutoff(now).getTime()
}
