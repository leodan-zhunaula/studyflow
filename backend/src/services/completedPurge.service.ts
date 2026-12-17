// =============================================================================
// services/completedPurge.service.ts — Caso de uso: borrar las completadas de más de 24 h (CP-011)
// =============================================================================
// Separado del temporizador (jobs/completedPurge.job.ts): aquí solo está QUÉ se hace y el reloj llega
// por parámetro, así se prueba con cualquier hora sin esperar.
//   - Borra, de todas las cuentas, las tareas con completedAt anterior a «ahora − 24 h».
//   - Las de Moodle dejan su lápida (no se reimportan). El repositorio lo hace en una transacción.
//   - Sus recordatorios viajan en la propia tarea; el historial de «Mis cambios» y los avisos de Revisión
//     se eliminan con ella (en PostgreSQL por cascada; en memoria, aquí).
//   - NO toca completedTotal: el contador histórico solo baja al desmarcar «completada».
// -----------------------------------------------------------------------------
import type { IReviewRepository } from '../repositories/review.repository.js'
import type { ITaskChangeRepository } from '../repositories/taskChange.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import { purgeCutoff } from './completion.rules.js'

export interface PurgeDependencies {
  tasks: ITaskRepository
  review?: IReviewRepository
  taskChanges?: ITaskChangeRepository
}

export interface PurgeResult {
  purged: number
}

export async function purgeExpiredCompletedTasks(deps: PurgeDependencies, now: Date): Promise<PurgeResult> {
  const purged = await deps.tasks.purgeCompletedBefore(purgeCutoff(now))
  for (const { userId, id } of purged) {
    await deps.review?.removeForTask(userId, id)
    await deps.taskChanges?.removeForTask(userId, id)
  }
  return { purged: purged.length }
}
