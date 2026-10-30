import type { SyncSummary } from '../api/moodle'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// ¿La sincronización cambió algo de lo que se ve en la app? Si no, no hace
// falta recargar tareas ni el archivo.
export function hasChanges({ created, updated, archived, restored }: SyncSummary): boolean {
  return created + updated + archived + restored > 0
}

// Frase principal del resultado de una sincronización: solo lo que cambió.
export function describeSummary(summary: SyncSummary): string {
  const { created, updated, archived, restored } = summary
  if (!hasChanges(summary)) return 'No hay tareas nuevas ni actividades por realizar.'
  const parts: string[] = []
  if (created > 0) parts.push(plural(created, 'tarea nueva importada', 'tareas nuevas importadas'))
  if (updated > 0) parts.push(plural(updated, 'actualizada', 'actualizadas'))
  if (archived > 0) parts.push(plural(archived, 'archivada', 'archivadas'))
  if (restored > 0) parts.push(plural(restored, 'recuperada del archivo', 'recuperadas del archivo'))
  return `${parts.join(' · ')}.`
}

// Detalle debajo de la frase: cuántos eventos se leyeron y qué pasó con ellos.
export function describeDetails({ processed, skipped, dismissed, incomplete, subjectsCreated }: SyncSummary): string {
  const parts = [plural(processed, 'evento procesado', 'eventos procesados')]
  if (skipped > 0) parts.push(`${skipped} sin cambios`)
  if (dismissed > 0) parts.push(plural(dismissed, 'ignorada porque la borraste', 'ignoradas porque las borraste'))
  if (subjectsCreated > 0) parts.push(plural(subjectsCreated, 'materia creada', 'materias creadas'))
  if (incomplete > 0) parts.push(`${incomplete} sin fecha o sin descripción`)
  return parts.join(' · ')
}
