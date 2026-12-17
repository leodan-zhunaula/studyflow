import type { Task } from '../types'
import { request, type ApiResult } from './client'
import { fakeDelay, PENDING } from './pendingBackend'
import { ok } from '../utils/result'
import { MOCK_TASK_CHANGES } from './mocks/taskChanges.mock'

// =============================================================================
// api/taskChanges.ts — «Mis cambios» de una tarea importada (contrato § 2.7 y § 3.2)
// =============================================================================
// Pantalla 26. Cuando editas una tarea que vino de Moodle, el backend guarda qué cambiaste
// (`kind: "mine"`) y qué pisó Moodle guardando tu versión (`kind: "moodleOverride"`).
// «Volver a mi versión» restaura TODOS los campos con cambios locales de una vez (CP-008).
//
// Integrado (17 dic): ya se llama a la API real. Si `PENDING.taskChanges` volviera a true se
// responde con un ejemplo de la misma forma (ver api/pendingBackend.ts); los mocks se conservan para pruebas.
// -----------------------------------------------------------------------------

export type TaskChangeKind = 'mine' | 'moodleOverride'
export type TaskChangeField = 'title' | 'description' | 'dueDate' | 'dueTime' | 'subjectId'

export interface TaskChange {
  id: string
  // Agrupa los campos guardados en una misma versión de la tarea.
  versionId: string
  kind: TaskChangeKind
  field: TaskChangeField
  // Lo último que envió Moodle y lo que escribiste tú.
  moodleValue: string | null
  myValue: string | null
  changedAt: string
}

// GET /api/tasks/:id/changes → 200 TaskChange[] (más reciente primero) · 404
export function getTaskChanges(taskId: string): Promise<ApiResult<TaskChange[]>> {
  if (PENDING.taskChanges) return fakeDelay(ok(MOCK_TASK_CHANGES))
  return request<TaskChange[]>(`/tasks/${encodeURIComponent(taskId)}/changes`)
}

// POST /api/tasks/:id/revert → 200 con la tarea ya restaurada · 404
// No lleva cuerpo: restaura de una vez todos los campos con cambios locales (CP-008).
export function revertTask(taskId: string): Promise<ApiResult<Task | null>> {
  if (PENDING.taskChanges) return fakeDelay(ok(null))
  return request<Task>(`/tasks/${encodeURIComponent(taskId)}/revert`, { method: 'POST' })
}
