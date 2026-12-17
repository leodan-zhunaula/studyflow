// =============================================================================
// repositories/stats.repository.ts — Puerto de las estadísticas por cuenta (CP-011)
// =============================================================================
// Hoy solo guarda `completedTotal`: cuántas tareas se han completado en la cuenta, aunque ya
// se hayan borrado. Sube al completar, NO baja al borrar (a mano ni por el trabajo de las 24 h) y
// solo baja si se desmarca «completada». Quién lo mantiene depende del adaptador: en PostgreSQL un
// trigger (atómico con el cambio de la tarea); en memoria, el propio repositorio de tareas.
// -----------------------------------------------------------------------------

import type { InMemoryTaskRepository } from './task.repository.js'

export interface IStatsRepository {
  getCompletedTotal(userId: string): Promise<number>
}

export class InMemoryStatsRepository implements IStatsRepository {
  constructor(private tasks: InMemoryTaskRepository) {}

  async getCompletedTotal(userId: string): Promise<number> {
    return this.tasks.getCompletedTotal(userId)
  }
}
