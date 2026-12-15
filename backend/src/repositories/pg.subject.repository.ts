// =============================================================================
// repositories/pg.subject.repository.ts — Materias en PostgreSQL
// =============================================================================
// Implementa la MISMA interfaz que el repositorio en memoria (ISubjectRepository),
// por eso el servicio no cambia ni una línea: esa es la ventaja de la
// arquitectura en capas.
//
// CONSULTAS PARAMETRIZADAS: los valores van en $1, $2... y se pasan aparte
// (`pool.query(sql, [valores])`). NUNCA se concatenan al texto del SQL: así
// una materia llamada `'; DROP TABLE tasks; --` es solo un nombre raro y no
// una inyección SQL.
// -----------------------------------------------------------------------------

import type { Pool } from 'pg'
import { ConflictError } from '../errors/AppError.js'
import { PG_FOREIGN_KEY_VIOLATION, PG_RESTRICT_VIOLATION, PG_UNIQUE_VIOLATION, isUuid, pgErrorCode } from '../db/pool.js'
import type { Subject, SubjectColor } from '../types/index.js'
import type { ISubjectRepository } from './subject.repository.js'

interface SubjectRow {
  id: string
  name: string
  color: SubjectColor
  moodle_course_code: string | null
}

const COLUMNS = 'id, name, color, moodle_course_code'

// La tabla ya usa nombres iguales a los del tipo Subject: no hay que traducir nada.
function toSubject(row: SubjectRow): Subject {
  return { id: row.id, name: row.name, color: row.color, moodleCourseCode: row.moodle_course_code }
}

// El índice único sobre lower(name) es la red de seguridad final: el servicio
// ya comprueba el nombre, pero dos peticiones simultáneas podrían colarse.
function rethrowNameConflict(error: unknown, name: string | undefined): never {
  if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
    throw new ConflictError(`Ya existe una materia llamada «${name ?? ''}».`)
  }
  throw error
}

export class PgSubjectRepository implements ISubjectRepository {
  constructor(private pool: Pool) {}

  async findAll(userId: string): Promise<Subject[]> {
    if (!isUuid(userId)) return []
    // Sin ORDER BY, PostgreSQL no garantiza ningún orden.
    const { rows } = await this.pool.query<SubjectRow>(
      `SELECT ${COLUMNS} FROM subjects WHERE user_id = $1 ORDER BY created_at, name`,
      [userId],
    )
    return rows.map(toSubject)
  }

  async findById(userId: string, id: string): Promise<Subject | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    const { rows } = await this.pool.query<SubjectRow>(
      `SELECT ${COLUMNS} FROM subjects WHERE id = $1 AND user_id = $2`,
      [id, userId],
    )
    return rows[0] ? toSubject(rows[0]) : null
  }

  async create(userId: string, subject: Subject): Promise<Subject> {
    try {
      const { rows } = await this.pool.query<SubjectRow>(
        `INSERT INTO subjects (id, user_id, name, color, moodle_course_code) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
        [subject.id, userId, subject.name, subject.color, subject.moodleCourseCode],
      )
      return toSubject(rows[0])
    } catch (error) {
      return rethrowNameConflict(error, subject.name)
    }
  }

  async update(userId: string, id: string, updates: Partial<Subject>): Promise<Subject | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    try {
      // COALESCE($3, name): si el valor nuevo es NULL (no se envió), conserva el actual.
      const { rows } = await this.pool.query<SubjectRow>(
        // El código de curso solo se cambia si `updates` lo trae (la sincronización
        // adopta una materia existente); `$5::boolean` distingue «no enviado» de «poner NULL».
        `UPDATE subjects SET name = COALESCE($3, name), color = COALESCE($4, color),
           moodle_course_code = CASE WHEN $5::boolean THEN $6 ELSE moodle_course_code END
         WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
        [
          id,
          userId,
          updates.name ?? null,
          updates.color ?? null,
          updates.moodleCourseCode !== undefined,
          updates.moodleCourseCode ?? null,
        ],
      )
      return rows[0] ? toSubject(rows[0]) : null
    } catch (error) {
      return rethrowNameConflict(error, updates.name)
    }
  }

  async delete(userId: string, id: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(id)) return false
    try {
      const result = await this.pool.query('DELETE FROM subjects WHERE id = $1 AND user_id = $2', [id, userId])
      return (result.rowCount ?? 0) > 0
    } catch (error) {
      // ON DELETE RESTRICT: la BD se niega si aún quedan tareas. El servicio ya
      // lo comprueba antes; esto cubre la carrera "alguien creó una tarea justo ahora".
      if (pgErrorCode(error) === PG_FOREIGN_KEY_VIOLATION || pgErrorCode(error) === PG_RESTRICT_VIOLATION) {
        throw new ConflictError('No se puede borrar la materia: todavía tiene tareas.')
      }
      throw error
    }
  }
}
