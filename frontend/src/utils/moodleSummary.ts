import type { SyncSummary } from '../api/moodle'

// Traduce el resumen de una sincronización a la frase que ve la persona.
export function describeSummary({ created, skipped, subjectsCreated }: SyncSummary): string {
  if (created === 0) {
    return 'No hay tareas nuevas ni actividades por realizar.'
  }
  const tareas = `${created} ${created === 1 ? 'tarea nueva importada' : 'tareas nuevas importadas'}`
  const extras = [
    skipped > 0 ? `${skipped} ya existían` : '',
    subjectsCreated > 0 ? `${subjectsCreated} ${subjectsCreated === 1 ? 'materia creada' : 'materias creadas'}` : '',
  ].filter(Boolean)
  return extras.length > 0 ? `${tareas} (${extras.join(', ')}).` : `${tareas}.`
}
