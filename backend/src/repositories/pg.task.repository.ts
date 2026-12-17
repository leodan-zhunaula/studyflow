// =============================================================================
// repositories/pg.task.repository.ts — Tareas en PostgreSQL
// =============================================================================
// Misma interfaz (ITaskRepository) que el repositorio en memoria. Aquí vive la
// traducción entre los dos mundos:
//   base de datos (snake_case)  <->  API/TypeScript (camelCase)
//   subject_id, due_date, created_at   <->   subjectId, dueDate, createdAt
// -----------------------------------------------------------------------------

import type { Pool } from 'pg'
import { isUuid } from '../db/pool.js'
import type { Priority, Task, TaskFilters, TaskSource } from '../types/index.js'
import type { MoodleFields } from '../services/review.rules.js'
import type { ITaskRepository, PurgedTask } from './task.repository.js'

interface TaskRow {
  id: string
  title: string
  description: string
  subject_id: string | null
  priority: Priority
  due_date: string | null
  due_time: string | null
  completed: boolean
  source: TaskSource
  external_uid: string | null
  confirmed_at: Date | null
  reminders: number[] | null
  reminder_at: Date | null
  completed_at: Date | null
  linked_to_moodle: boolean
  moodle_updated_at: Date | null
  external_url: string | null
  created_at: Date
  updated_at: Date
}

// `due_date::text` convierte el DATE a texto 'AAAA-MM-DD' EN LA BASE DE DATOS.
// Si no, `pg` lo entrega como objeto Date de JavaScript a medianoche local, y
// según la zona horaria el día podría desplazarse (2026-10-30 -> 2026-10-29).
// El frontend espera justo el texto 'AAAA-MM-DD'.
// `to_char(due_time, 'HH24:MI')` hace lo mismo con la hora: TIME::text daría
// '10:30:00' y la API usa 'HH:MM'. to_char(NULL) devuelve NULL.
const COLUMNS = `id, title, description, subject_id, priority, due_date::text AS due_date,
  to_char(due_time, 'HH24:MI') AS due_time, completed, source, external_uid, confirmed_at, reminders, reminder_at, completed_at, linked_to_moodle, moodle_updated_at, external_url, created_at, updated_at`

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    subjectId: row.subject_id,
    priority: row.priority,
    dueDate: row.due_date,
    dueTime: row.due_time,
    completed: row.completed,
    source: row.source,
    externalUid: row.external_uid,
    confirmedAt: row.confirmed_at?.toISOString() ?? null,
    reminders: row.reminders,
    reminderAt: row.reminder_at?.toISOString() ?? null,
    completedAt: row.completed_at?.toISOString() ?? null,
    linkedToMoodle: row.linked_to_moodle,
    moodleUpdatedAt: row.moodle_updated_at?.toISOString() ?? null,
    externalUrl: row.external_url,
    // TIMESTAMPTZ llega como Date; la API lo expone como texto ISO 8601.
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

// Qué columna de la BD corresponde a cada campo editable de Task.
// Es una LISTA BLANCA: solo estos nombres entran al texto del SQL, y vienen de
// aquí (no del usuario), así que construir el UPDATE dinámicamente es seguro.
const UPDATABLE_COLUMNS: Partial<Record<keyof Task, string>> = {
  title: 'title',
  description: 'description',
  subjectId: 'subject_id',
  priority: 'priority',
  dueDate: 'due_date',
  dueTime: 'due_time',
  completed: 'completed',
  confirmedAt: 'confirmed_at',
  reminders: 'reminders',
  reminderAt: 'reminder_at',
  completedAt: 'completed_at',
  linkedToMoodle: 'linked_to_moodle',
  moodleUpdatedAt: 'moodle_updated_at',
  externalUrl: 'external_url',
}

export class PgTaskRepository implements ITaskRepository {
  constructor(private pool: Pool) {}

  async findAll(userId: string, filters?: TaskFilters): Promise<Task[]> {
    if (!isUuid(userId)) return []
    // Construimos el WHERE solo con los filtros recibidos, siempre acotado a `user_id`.
    const values: unknown[] = [userId]
    const conditions: string[] = ['user_id = $1']

    if (filters?.subjectId === null) {
      // «Sin materia». En SQL `subject_id = NULL` NUNCA es verdadero (NULL no
      // es igual a nada, ni a sí mismo): hay que escribir IS NULL.
      conditions.push('subject_id IS NULL')
    } else if (filters?.subjectId !== undefined) {
      // Un id que no es UUID no puede coincidir con nada: lista vacía (no un 500).
      if (!isUuid(filters.subjectId)) return []
      values.push(filters.subjectId)
      conditions.push(`subject_id = $${values.length}`)
    }
    if (filters?.completed !== undefined) {
      values.push(filters.completed)
      conditions.push(`completed = $${values.length}`)
    }
    if (filters?.priority !== undefined) {
      values.push(filters.priority)
      conditions.push(`priority = $${values.length}`)
    }
    if (filters?.source !== undefined) {
      values.push(filters.source)
      conditions.push(`source = $${values.length}`)
    }

    const where = `WHERE ${conditions.join(' AND ')}`
    const { rows } = await this.pool.query<TaskRow>(
      `SELECT ${COLUMNS} FROM tasks ${where} ORDER BY created_at DESC, id`,
      values,
    )
    return rows.map(toTask)
  }

  async findById(userId: string, id: string): Promise<Task | null> {
    if (!isUuid(userId) || !isUuid(id)) return null
    const { rows } = await this.pool.query<TaskRow>(
      `SELECT ${COLUMNS} FROM tasks WHERE id = $1 AND user_id = $2`,
      [id, userId],
    )
    return rows[0] ? toTask(rows[0]) : null
  }

  async create(userId: string, task: Task, snapshot: MoodleFields | null = null): Promise<Task> {
    // `source` y `external_uid` viajan juntos (el CHECK `tasks_source_uid_check`
    // lo exige) y `(user_id, external_uid)` es UNIQUE: la BD es la última barrera
    // contra duplicados de Moodle dentro de la cuenta.
    const { rows } = await this.pool.query<TaskRow>(
      `INSERT INTO tasks (id, user_id, title, description, subject_id, priority, due_date, due_time, completed, source,
                          external_uid, confirmed_at, reminders, reminder_at, completed_at, linked_to_moodle, moodle_updated_at,
                          external_url, moodle_snapshot, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
       RETURNING ${COLUMNS}`,
      [
        task.id,
        userId,
        task.title,
        task.description,
        task.subjectId,
        task.priority,
        task.dueDate,
        task.dueTime,
        task.completed,
        task.source,
        task.externalUid,
        task.confirmedAt,
        task.reminders,
        task.reminderAt,
        task.completedAt,
        task.linkedToMoodle,
        task.moodleUpdatedAt,
        task.externalUrl,
        snapshot ? JSON.stringify(snapshot) : null,
        task.createdAt,
        task.updatedAt,
      ],
    )
    return toTask(rows[0])
  }

  async update(userId: string, id: string, updates: Partial<Task>): Promise<Task | null> {
    if (!isUuid(userId) || !isUuid(id)) return null

    const assignments: string[] = []
    const values: unknown[] = [id, userId]
    for (const [field, column] of Object.entries(UPDATABLE_COLUMNS)) {
      const value = updates[field as keyof Task]
      if (value === undefined) continue // campo no enviado: no se toca
      values.push(value)
      assignments.push(`${column} = $${values.length}`)
    }
    // updated_at se refresca SIEMPRE, igual que hace el repositorio en memoria.
    assignments.push('updated_at = now()')

    const { rows } = await this.pool.query<TaskRow>(
      `UPDATE tasks SET ${assignments.join(', ')} WHERE id = $1 AND user_id = $2 RETURNING ${COLUMNS}`,
      values,
    )
    return rows[0] ? toTask(rows[0]) : null
  }

  // CP-011: borrar + lápidas en UNA transacción (o se hace todo o nada). El contador completedTotal
  // no se toca: el trigger solo reacciona a completar/desmarcar, no a borrar.
  async purgeCompletedBefore(cutoff: Date): Promise<PurgedTask[]> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const { rows } = await client.query<{ id: string; user_id: string; external_uid: string | null }>(
        'DELETE FROM tasks WHERE completed AND completed_at IS NOT NULL AND completed_at < $1 RETURNING id, user_id, external_uid',
        [cutoff],
      )
      for (const row of rows) {
        if (row.external_uid === null) continue
        await client.query(
          'INSERT INTO dismissed_external_uids (user_id, external_uid) VALUES ($1, $2) ON CONFLICT (user_id, external_uid) DO NOTHING',
          [row.user_id, row.external_uid],
        )
      }
      await client.query('COMMIT')
      return rows.map((row) => ({ userId: row.user_id, id: row.id, externalUid: row.external_uid }))
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async delete(userId: string, id: string): Promise<boolean> {
    if (!isUuid(userId) || !isUuid(id)) return false
    const result = await this.pool.query('DELETE FROM tasks WHERE id = $1 AND user_id = $2', [id, userId])
    return (result.rowCount ?? 0) > 0
  }

  async reassignSubject(userId: string, fromSubjectId: string, toSubjectId: string): Promise<number> {
    if (!isUuid(userId) || !isUuid(fromSubjectId) || !isUuid(toSubjectId)) return 0
    // UNA sola sentencia: o se mueven todas las tareas de la cuenta o ninguna (atómica).
    const result = await this.pool.query(
      // La copia de Moodle también cambia de materia (no es una edición del estudiante).
      // (`$1::uuid` y `$3::uuid` explícitos: PostgreSQL no admite un mismo parámetro con dos tipos.)
      `UPDATE tasks SET subject_id = $3::uuid, updated_at = now(),
         moodle_snapshot = CASE WHEN moodle_snapshot->>'subjectId' = $1::uuid::text
           THEN jsonb_set(moodle_snapshot, '{subjectId}', to_jsonb($3::uuid::text)) ELSE moodle_snapshot END
       WHERE subject_id = $1::uuid AND user_id = $2`,
      [fromSubjectId, userId, toSubjectId],
    )
    return result.rowCount ?? 0
  }

  async unassignSubject(userId: string, subjectId: string): Promise<number> {
    if (!isUuid(userId) || !isUuid(subjectId)) return 0
    const result = await this.pool.query(
      `UPDATE tasks SET subject_id = NULL, updated_at = now(),
         moodle_snapshot = CASE WHEN moodle_snapshot->>'subjectId' = $1::uuid::text
           THEN jsonb_set(moodle_snapshot, '{subjectId}', 'null'::jsonb) ELSE moodle_snapshot END
       WHERE subject_id = $1::uuid AND user_id = $2`,
      [subjectId, userId],
    )
    return result.rowCount ?? 0
  }

  async findExternalUids(userId: string): Promise<Set<string>> {
    if (!isUuid(userId)) return new Set()
    const { rows } = await this.pool.query<{ external_uid: string }>(
      'SELECT external_uid FROM tasks WHERE user_id = $1 AND external_uid IS NOT NULL',
      [userId],
    )
    return new Set(rows.map((r) => r.external_uid))
  }

  async dismissExternalUid(userId: string, uid: string): Promise<void> {
    if (!isUuid(userId)) return
    // ON CONFLICT DO NOTHING: apuntar dos veces el mismo UID en la misma cuenta no es un error.
    await this.pool.query(
      'INSERT INTO dismissed_external_uids (user_id, external_uid) VALUES ($1, $2) ON CONFLICT (user_id, external_uid) DO NOTHING',
      [userId, uid],
    )
  }

  async findDismissedUids(userId: string): Promise<Set<string>> {
    if (!isUuid(userId)) return new Set()
    const { rows } = await this.pool.query<{ external_uid: string }>(
      'SELECT external_uid FROM dismissed_external_uids WHERE user_id = $1',
      [userId],
    )
    return new Set(rows.map((r) => r.external_uid))
  }

  async findMoodleSnapshots(userId: string): Promise<Map<string, MoodleFields>> {
    const result = new Map<string, MoodleFields>()
    if (!isUuid(userId)) return result
    const { rows } = await this.pool.query<{ id: string; moodle_snapshot: MoodleFields }>(
      'SELECT id, moodle_snapshot FROM tasks WHERE user_id = $1 AND moodle_snapshot IS NOT NULL',
      [userId],
    )
    for (const row of rows) result.set(row.id, row.moodle_snapshot)
    return result
  }

  async setMoodleSnapshot(userId: string, id: string, snapshot: MoodleFields): Promise<void> {
    if (!isUuid(userId) || !isUuid(id)) return
    // No toca updated_at: la copia es un dato interno, no un cambio de la tarea.
    await this.pool.query('UPDATE tasks SET moodle_snapshot = $3 WHERE id = $1 AND user_id = $2', [
      id,
      userId,
      JSON.stringify(snapshot),
    ])
  }
}
