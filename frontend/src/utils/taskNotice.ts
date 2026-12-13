import type { Task } from '../types'

// =============================================================================
// utils/taskNotice.ts — aviso tras crear una tarea «incompleta» (pantalla 34)
// =============================================================================
// Como solo el título es obligatorio, una tarea puede nacer sin materia o sin
// fecha. El aviso le dice a la persona DÓNDE la va a encontrar (Nielsen:
// visibilidad del estado del sistema) y le ofrece «Añadir detalles». Devuelve
// null si la tarea ya está completa y no hace falta avisar.
// -----------------------------------------------------------------------------
export function describeCreatedTask(task: Pick<Task, 'subjectId' | 'dueDate'>): string | null {
  const noSubject = task.subjectId === null
  const noDate = task.dueDate === null
  if (!noSubject && !noDate) return null
  const what = noSubject && noDate ? 'sin materia ni fecha' : noSubject ? 'sin materia' : 'sin fecha'
  const where = noDate ? '«Sin fecha»' : '«Sin materia»'
  return `Tarea creada ${what}. Aparece en ${where}; añade los detalles cuando quieras.`
}
