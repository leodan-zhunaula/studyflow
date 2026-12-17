// repositories/pg.stats.repository.ts — Estadísticas por cuenta en PostgreSQL (tabla account_stats)
import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { IStatsRepository } from './stats.repository.js'

export class PgStatsRepository implements IStatsRepository {
  constructor(private pool: Pool) {}

  async getCompletedTotal(userId: string): Promise<number> {
    if (!isUuid(userId)) return 0
    const { rows } = await this.pool.query<{ completed_total: number }>('SELECT completed_total FROM account_stats WHERE user_id = $1', [userId])
    return rows[0]?.completed_total ?? 0
  }
}
