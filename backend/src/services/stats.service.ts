// =============================================================================
// services/stats.service.ts — Estadísticas de la cuenta (CP-011, GET /api/stats)
// =============================================================================
//   completedTotal → contador histórico (no baja al borrar; solo al desmarcar «completada»).
//   open           → tareas pendientes VISIBLES: no completadas y sin aviso «ya no está en Moodle» abierto
//                    (las mismas que muestra GET /api/tasks).
// Inicio calcula completedTotal / (completedTotal + open).
// -----------------------------------------------------------------------------
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import type { IReviewRepository } from '../repositories/review.repository.js'
import type { IStatsRepository } from '../repositories/stats.repository.js'
import type { ITaskRepository } from '../repositories/task.repository.js'
import { ok, type Result } from '../shared/result.js'
import type { AppError } from '../errors/AppError.js'
import type { AccountStats } from '../types/index.js'

export class StatsService {
  constructor(
    private statsRepository: IStatsRepository,
    private taskRepository: ITaskRepository,
    private reviewRepository?: IReviewRepository,
  ) {}

  async getStats(userId: string = DEFAULT_ACCOUNT_ID): Promise<Result<AccountStats, AppError>> {
    const [completedTotal, pending, hidden] = await Promise.all([
      this.statsRepository.getCompletedTotal(userId),
      this.taskRepository.findAll(userId, { completed: false }),
      this.reviewRepository?.findOpenTaskIds(userId, 'missing') ?? Promise.resolve(new Set<string>()),
    ])
    return ok({ completedTotal, open: pending.filter((task) => !hidden.has(task.id)).length })
  }
}
