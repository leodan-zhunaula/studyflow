// =============================================================================
// repositories/taskChange.repository.ts — Puerto de «Mis cambios» (hito 5, CP-008)
// =============================================================================
// Interfaz + adaptador en memoria. El adaptador de PostgreSQL (pg.taskChange.repository.ts) cumple la
// misma interfaz; el servicio no sabe cuál usa. Aquí NO hay reglas de negocio: solo guardar y leer.
// La retención (máximo de versiones por tarea) la pide el servicio con `maxVersions`.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import type { TaskChange, TaskChangeKind } from '../types/index.js'
import type { ChangeRow } from '../services/taskChange.rules.js'

export interface ITaskChangeRepository {
  // Guarda UNA versión (las filas de una misma edición) y descarta las más antiguas hasta quedarse
  // con `maxVersions` por tarea.
  addVersion(userId: string, taskId: string, kind: TaskChangeKind, rows: ChangeRow[], changedAt: string, maxVersions: number): Promise<string | null>
  // Historial de una tarea, lo más reciente primero.
  findByTask(userId: string, taskId: string): Promise<TaskChange[]>
  // Ids de las tareas de la cuenta que tienen historial (para `hasLocalChanges`).
  findTaskIdsWithChanges(userId: string): Promise<Set<string>>
  // Borra el historial de una tarea (al completarla o borrarla).
  removeForTask(userId: string, taskId: string): Promise<void>
}

interface StoredChange extends TaskChange {
  userId: string
  taskId: string
}

export class InMemoryTaskChangeRepository implements ITaskChangeRepository {
  // En orden de inserción (lo último = lo más reciente).
  private rows: StoredChange[] = []

  async addVersion(userId: string, taskId: string, kind: TaskChangeKind, rows: ChangeRow[], changedAt: string, maxVersions: number): Promise<string | null> {
    if (rows.length === 0) return null
    const versionId = randomUUID()
    for (const row of rows) {
      this.rows.push({ id: randomUUID(), userId, taskId, versionId, kind, field: row.field, moodleValue: row.moodleValue, myValue: row.myValue, changedAt })
    }
    // Retención: las versiones de ESTA tarea, de la más nueva a la más antigua.
    const versions: string[] = []
    for (const row of [...this.rows].reverse()) {
      if (row.userId === userId && row.taskId === taskId && !versions.includes(row.versionId)) versions.push(row.versionId)
    }
    const drop = new Set(versions.slice(maxVersions))
    if (drop.size > 0) this.rows = this.rows.filter((row) => !(row.userId === userId && row.taskId === taskId && drop.has(row.versionId)))
    return versionId
  }

  async findByTask(userId: string, taskId: string): Promise<TaskChange[]> {
    return [...this.rows]
      .reverse()
      .filter((row) => row.userId === userId && row.taskId === taskId)
      .map(({ userId: _u, taskId: _t, ...change }) => ({ ...change }))
  }

  async findTaskIdsWithChanges(userId: string): Promise<Set<string>> {
    return new Set(this.rows.filter((row) => row.userId === userId).map((row) => row.taskId))
  }

  async removeForTask(userId: string, taskId: string): Promise<void> {
    this.rows = this.rows.filter((row) => !(row.userId === userId && row.taskId === taskId))
  }
}
