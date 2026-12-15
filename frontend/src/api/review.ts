import type { Task } from '../types'
import { request, type ApiResult } from './client'

// =============================================================================
// api/review.ts — Revisión v0.4 (contrato § 2.6 y § 3.6)
// =============================================================================
// Cuando una sincronización con Moodle encuentra algo que NO debe decidir sola,
// el backend crea un «aviso» (ReviewItem) y espera a que la persona decida:
//   missing    una tarea importada ya no viene en el calendario  → Conservar / Descartar
//   returned   una tarea que conservaste volvió a aparecer       → Vincular / Mantener separada
//   duplicate  dos tareas se parecen ≥ 80 %                       → Mantener ambas / Quedarme con una
//   changed    Moodle cambió algo que habías editado o completado → Aceptar lo de Moodle / Volver a mi versión
//   subject    materia nueva de Moodle (pantalla 25)              → Poner nombre / Fusionar / Mantener separadas
// -----------------------------------------------------------------------------

export type ReviewType = 'missing' | 'duplicate' | 'changed' | 'subject' | 'returned'
export type ReviewChangeField = 'title' | 'description' | 'dueDate' | 'dueTime' | 'subjectId'

export interface ReviewChange {
  field: ReviewChangeField
  // `before` = TU versión actual; `after` = lo que Moodle envió ahora.
  before: string | null
  after: string | null
}

export interface ReviewItem {
  id: string
  type: ReviewType
  taskId: string | null // tarea afectada (null en 'subject')
  otherTaskId: string | null // solo 'duplicate': la otra tarea parecida
  subjectId: string | null
  similarSubjectId: string | null
  courseCode: string | null
  importedTaskCount: number | null
  similarity: number | null // 0–100
  changes: ReviewChange[] | null // solo 'changed'
  createdAt: string // cuándo se detectó (ISO)
  keptAt: string | null // solo 'returned': cuándo se conservó
  autoDeleteAt: string | null // solo 'missing' con borrado automático
}

// Cada acción es una unión discriminada por `action`: TypeScript no deja enviar
// `keepOne` sin decir qué tarea se queda.
export type ReviewAction =
  | { action: 'keep' } // missing: conservar (queda sin vínculo con Moodle)
  | { action: 'discard' } // missing: borrar y no volver a importar
  | { action: 'keepBoth' } // duplicate
  | { action: 'keepOne'; keepTaskId: string } // duplicate: borra la otra
  | { action: 'acceptMoodle' } // changed
  | { action: 'keepMine' } // changed
  | { action: 'relink' } // returned: vincular de nuevo con Moodle
  | { action: 'keepSeparate' } // returned y subject
  | { action: 'rename'; name: string } // subject: ponerle nombre (409 si otra materia ya se llama así)
  | { action: 'merge'; intoSubjectId: string } // subject: fusionar en una materia existente

export interface ResolveResult {
  resolved: ReviewItem
  // La tarea afectada (o la que queda en `keepOne`); null si se borró (`discard`).
  task: Task | null
}

// GET /api/review[?type=] → avisos abiertos, los más antiguos primero.
export function getReviewItems(type?: ReviewType): Promise<ApiResult<ReviewItem[]>> {
  return request<ReviewItem[]>(type ? `/review?type=${type}` : '/review')
}

// POST /api/review/:id/resolve → 200 { resolved, task }; 404 no existe; 409 ya resuelto;
// 400 acción que no corresponde al tipo.
export function resolveReviewItem(id: string, action: ReviewAction): Promise<ApiResult<ResolveResult>> {
  return request<ResolveResult>(`/review/${encodeURIComponent(id)}/resolve`, { method: 'POST', body: JSON.stringify(action) })
}
