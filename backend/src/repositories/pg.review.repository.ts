// =============================================================================
// repositories/pg.review.repository.ts — Elementos de Revisión en PostgreSQL
// =============================================================================
// Misma interfaz (IReviewRepository) que la versión en memoria. Las columnas de
// ids son UUID: un id con otra forma no puede coincidir con nada, así que se
// responde «no existe» sin enviar la consulta (evita un error 500 de la BD).
// -----------------------------------------------------------------------------

import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { ReviewChange, ReviewMoodleFields, ReviewResolution, ReviewType } from '../types/index.js'
import type {
  IReviewRepository,
  NewReviewItem,
  ReviewItemPatch,
  StoredReviewItem,
} from './review.repository.js'

interface ReviewRow {
  id: string
  type: ReviewType
  task_id: string | null
  other_task_id: string | null
  subject_id: string | null
  similar_subject_id: string | null
  course_code: string | null
  similarity: number | null
  changes: ReviewChange[] | null
  moodle_fields: ReviewMoodleFields | null
  kept_at: Date | null
  created_at: Date
  resolved_at: Date | null
  resolution: ReviewResolution | null
}

const COLUMNS = `id, type, task_id, other_task_id, subject_id, similar_subject_id, course_code, similarity,
  changes, moodle_fields, kept_at, created_at, resolved_at, resolution`

function toItem(row: ReviewRow): StoredReviewItem {
  return {
    id: row.id,
    type: row.type,
    taskId: row.task_id,
    otherTaskId: row.other_task_id,
    subjectId: row.subject_id,
    similarSubjectId: row.similar_subject_id,
    courseCode: row.course_code,
    similarity: row.similarity,
    changes: row.changes,
    moodleFields: row.moodle_fields,
    keptAt: row.kept_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
    resolvedAt: row.resolved_at?.toISOString() ?? null,
    resolution: row.resolution,
  }
}

const json = (value: unknown) => (value === null || value === undefined ? null : JSON.stringify(value))

export class PgReviewRepository implements IReviewRepository {
  constructor(private pool: Pool) {}

  async create(userId: string, item: NewReviewItem): Promise<StoredReviewItem> {
    const { rows } = await this.pool.query<ReviewRow>(
      `INSERT INTO review_items (user_id, type, task_id, other_task_id, subject_id, similar_subject_id, course_code,
                                 similarity, changes, moodle_fields, kept_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::timestamptz, now()))
       RETURNING ${COLUMNS}`,
      [
        userId,
        item.type,
        item.taskId ?? null,
        item.otherTaskId ?? null,
        item.subjectId ?? null,
        item.similarSubjectId ?? null,
        item.courseCode ?? null,
        item.similarity ?? null,
        json(item.changes),
        json(item.moodleFields),
        item.keptAt ?? null,
        item.createdAt ?? null,
      ],
    )
    return toItem(rows[0])
  }

  async findOpen(userId: string, type?: ReviewType): Promise<StoredReviewItem[]> {
    if (!isUuid(userId)) return []
    const values: unknown[] = [userId]
    let typeFilter = ''
    if (type !== undefined) {
      values.push(type)
      typeFilter = 'AND type = $2'
    }
    const { rows } = await this.pool.query<ReviewRow>(
      `SELECT ${COLUMNS} FROM review_items
       WHERE user_id = $1 AND resolved_at IS NULL ${typeFilter}
       ORDER BY created_at, id`,
      values,
    )
    return rows.map(toItem)
  }

  async findById(userId: string, id: string): Promise<StoredReviewItem | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    const { rows } = await this.pool.query<ReviewRow>(
      `SELECT ${COLUMNS} FROM review_items WHERE id = $1 AND user_id = $2`,
      [id, userId],
    )
    return rows[0] ? toItem(rows[0]) : null
  }

  async findOpenFor(
    userId: string,
    type: ReviewType,
    target: { taskId?: string; subjectId?: string },
  ): Promise<StoredReviewItem | null> {
    if (!isUuid(userId)) return null
    if ((target.taskId !== undefined && !isUuid(target.taskId)) || (target.subjectId !== undefined && !isUuid(target.subjectId))) {
      return null
    }
    const values: unknown[] = [userId, type]
    const conditions = ['user_id = $1', 'type = $2', 'resolved_at IS NULL']
    if (target.taskId !== undefined) {
      values.push(target.taskId)
      conditions.push(`task_id = $${values.length}`)
    }
    if (target.subjectId !== undefined) {
      values.push(target.subjectId)
      conditions.push(`subject_id = $${values.length}`)
    }
    const { rows } = await this.pool.query<ReviewRow>(
      `SELECT ${COLUMNS} FROM review_items WHERE ${conditions.join(' AND ')} ORDER BY created_at LIMIT 1`,
      values,
    )
    return rows[0] ? toItem(rows[0]) : null
  }

  async patch(userId: string, id: string, patch: ReviewItemPatch): Promise<StoredReviewItem | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    // Lista blanca de columnas: los nombres salen de aquí, nunca del cliente.
    const columns: Array<[keyof ReviewItemPatch, string, boolean]> = [
      ['changes', 'changes', true],
      ['moodleFields', 'moodle_fields', true],
      ['similarity', 'similarity', false],
      ['similarSubjectId', 'similar_subject_id', false],
    ]
    const assignments: string[] = []
    const values: unknown[] = [id, userId]
    for (const [field, column, isJson] of columns) {
      const value = patch[field]
      if (value === undefined) continue
      values.push(isJson ? json(value) : value)
      assignments.push(`${column} = $${values.length}`)
    }
    if (assignments.length === 0) return this.findById(userId, id)
    const { rows } = await this.pool.query<ReviewRow>(
      `UPDATE review_items SET ${assignments.join(', ')} WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
      values,
    )
    return rows[0] ? toItem(rows[0]) : null
  }

  async resolve(
    userId: string,
    id: string,
    resolution: ReviewResolution,
    at: string,
  ): Promise<StoredReviewItem | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    // `resolved_at IS NULL`: dos resoluciones a la vez no pueden ganar las dos.
    const { rows } = await this.pool.query<ReviewRow>(
      `UPDATE review_items SET resolved_at = $3, resolution = $4
       WHERE id = $1 AND user_id = $2 AND resolved_at IS NULL
       RETURNING ${COLUMNS}`,
      [id, userId, at, resolution],
    )
    return rows[0] ? toItem(rows[0]) : null
  }

  async hasResolved(userId: string, type: ReviewType, taskId: string, resolution: ReviewResolution): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(taskId)) return false
    const { rows } = await this.pool.query(
      'SELECT 1 FROM review_items WHERE user_id = $1 AND type = $2 AND task_id = $3 AND resolution = $4 LIMIT 1',
      [userId, type, taskId, resolution],
    )
    return rows.length > 0
  }

  async findOpenTaskIds(userId: string, type: ReviewType): Promise<Set<string>> {
    if (!isUuid(userId)) return new Set()
    const { rows } = await this.pool.query<{ task_id: string }>(
      'SELECT task_id FROM review_items WHERE user_id = $1 AND type = $2 AND resolved_at IS NULL AND task_id IS NOT NULL',
      [userId, type],
    )
    return new Set(rows.map((r) => r.task_id))
  }

  async removeForTask(userId: string, taskId: string): Promise<void> {
    if (!isUuid(userId) || !isUuid(taskId)) return
    await this.pool.query(
      'DELETE FROM review_items WHERE user_id = $1 AND (task_id = $2 OR other_task_id = $2)',
      [userId, taskId],
    )
  }

  async removeForSubject(userId: string, subjectId: string): Promise<void> {
    if (!isUuid(userId) || !isUuid(subjectId)) return
    await this.pool.query('DELETE FROM review_items WHERE user_id = $1 AND subject_id = $2', [userId, subjectId])
  }
}
