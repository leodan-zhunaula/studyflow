import type { SyncSummary } from '../api/moodle'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Frase principal del resultado de una sincronización.
export function describeSummary({ created }: SyncSummary): string {
  if (created === 0) return 'No hay tareas nuevas ni actividades por realizar.'
  return `${plural(created, 'tarea nueva importada', 'tareas nuevas importadas')}.`
}

// Detalle debajo de la frase: cuántos eventos se leyeron y qué pasó con ellos.
export function describeDetails({ processed, skipped, incomplete, subjectsCreated }: SyncSummary): string {
  const parts = [plural(processed, 'evento procesado', 'eventos procesados')]
  if (skipped > 0) parts.push(`${skipped} ya existían`)
  if (subjectsCreated > 0) parts.push(plural(subjectsCreated, 'materia creada', 'materias creadas'))
  if (incomplete > 0) parts.push(`${incomplete} sin fecha o sin descripción`)
  return parts.join(' · ')
}
