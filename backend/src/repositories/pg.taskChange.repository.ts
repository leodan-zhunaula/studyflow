// repositories/pg.taskChange.repository.ts — «Mis cambios» en PostgreSQL (tabla task_changes)
import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { ChangeRow } from '../services/taskChange.rules.js'
import type { TaskChange, TaskChangeField, TaskChangeKind } from '../types/index.js'
import type { ITaskChangeRepository } from './taskChange.repository.js'

interface ChangeRecord {
  id: string
  version_id: string
  kind: TaskChangeKind
  field: TaskChangeField
  moodle_value: string | null
  my_value: string | null
  changed_at: Date
}

export class PgTaskChangeRepository implements ITaskChangeRepository {
  constructor(private pool: Pool) {}

  async addVersion(userId: string, taskId: string, kind: TaskChangeKind, rows: ChangeRow[], changedAt: string, maxVersions: number): Promise<string | null> {
    if (rows.length === 0 || !isUuid(userId) || !isUuid(taskId)) return null
    const versionId = randomUUID()
    const client = await this.pool.connect()
    try {
      // Versión nueva + recorte de las antiguas en UNA transacción: nunca queda una versión a medias.
      await client.query('BEGIN')
      for (const row of rows) {
        await client.query(
          `INSERT INTO task_changes (id, user_id, task_id, version_id, kind, field, moodle_value, my_value, changed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [randomUUID(), userId, taskId, versionId, kind, row.field, row.moodleValue, row.myValue, changedAt],
        )
      }
      await client.query(
        `DELETE FROM task_changes
          WHERE task_id = $1 AND user_id = $2 AND version_id NOT IN (
            SELECT version_id FROM task_changes WHERE task_id = $1 AND user_id = $2
            GROUP BY version_id ORDER BY max(seq) DESC LIMIT $3)`,
        [taskId, userId, maxVersions],
      )
      await client.query('COMMIT')
      return versionId
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async findByTask(userId: string, taskId: string): Promise<TaskChange[]> {
    if (!isUuid(userId) || !isUuid(taskId)) return []
    const { rows } = await this.pool.query<ChangeRecord>(
      `SELECT id, version_id, kind, field, moodle_value, my_value, changed_at
         FROM task_changes WHERE task_id = $1 AND user_id = $2 ORDER BY seq DESC`,
      [taskId, userId],
    )
    return rows.map((row) => ({
      id: row.id,
      versionId: row.version_id,
      kind: row.kind,
      field: row.field,
      moodleValue: row.moodle_value,
      myValue: row.my_value,
      changedAt: row.changed_at.toISOString(),
    }))
  }

  async findTaskIdsWithChanges(userId: string): Promise<Set<string>> {
    if (!isUuid(userId)) return new Set()
    const { rows } = await this.pool.query<{ task_id: string }>('SELECT DISTINCT task_id FROM task_changes WHERE user_id = $1', [userId])
    return new Set(rows.map((row) => row.task_id))
  }

  async removeForTask(userId: string, taskId: string): Promise<void> {
    if (!isUuid(userId) || !isUuid(taskId)) return
    await this.pool.query('DELETE FROM task_changes WHERE task_id = $1 AND user_id = $2', [taskId, userId])
  }
}
