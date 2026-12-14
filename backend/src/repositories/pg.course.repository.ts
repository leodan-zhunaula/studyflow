// =============================================================================
// repositories/pg.course.repository.ts — Reglas por curso de Moodle (PostgreSQL)
// =============================================================================

import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { CoursePolicy, MoodleCourse } from '../types/index.js'
import type { ICourseRepository } from './course.repository.js'

interface CourseRow {
  code: string
  subject_id: string | null
  policy: CoursePolicy
}

const toCourse = (row: CourseRow): MoodleCourse => ({ code: row.code, subjectId: row.subject_id, policy: row.policy })

export class PgCourseRepository implements ICourseRepository {
  constructor(private pool: Pool) {}

  async findAll(userId: string): Promise<MoodleCourse[]> {
    if (!isUuid(userId)) return []
    const { rows } = await this.pool.query<CourseRow>(
      'SELECT code, subject_id, policy FROM moodle_courses WHERE user_id = $1 ORDER BY code',
      [userId],
    )
    return rows.map(toCourse)
  }

  async find(userId: string, code: string): Promise<MoodleCourse | null> {
    if (!isUuid(userId)) return null
    const { rows } = await this.pool.query<CourseRow>(
      'SELECT code, subject_id, policy FROM moodle_courses WHERE user_id = $1 AND lower(code) = lower($2)',
      [userId, code.trim()],
    )
    return rows[0] ? toCourse(rows[0]) : null
  }

  async upsert(
    userId: string,
    rule: { code: string; subjectId: string | null; policy: CoursePolicy },
  ): Promise<MoodleCourse> {
    // El índice único es sobre (user_id, lower(code)): ON CONFLICT lo nombra con la misma expresión.
    const { rows } = await this.pool.query<CourseRow>(
      `INSERT INTO moodle_courses (user_id, code, subject_id, policy) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, lower(code))
       DO UPDATE SET code = EXCLUDED.code, subject_id = EXCLUDED.subject_id, policy = EXCLUDED.policy, updated_at = now()
       RETURNING code, subject_id, policy`,
      [userId, rule.code.trim(), rule.subjectId, rule.policy],
    )
    return toCourse(rows[0])
  }

  async clearSubject(userId: string, subjectId: string): Promise<void> {
    if (!isUuid(userId) || !isUuid(subjectId)) return
    await this.pool.query('UPDATE moodle_courses SET subject_id = NULL, updated_at = now() WHERE user_id = $1 AND subject_id = $2', [
      userId,
      subjectId,
    ])
  }
}
