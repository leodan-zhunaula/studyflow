import type { Subject } from '../types'
import { request, requestNoContent, type ApiResult } from './client'

// GET /api/subjects → lista de materias/etiquetas
export function getSubjects(): Promise<ApiResult<Subject[]>> {
  return request<Subject[]>('/subjects')
}

// POST /api/subjects → crear nueva materia/etiqueta
export function createSubject(data: { name: string; color?: string }): Promise<ApiResult<Subject>> {
  return request<Subject>('/subjects', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

// PUT /api/subjects/:id → actualizar materia/etiqueta
export function updateSubject(id: string, data: { name?: string; color?: string }): Promise<ApiResult<Subject>> {
  return request<Subject>(`/subjects/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// Qué hacer con las tareas de la materia que se borra (contrato § 3.3):
//   merge    → pasan a otra materia (`?tasks=merge&into=<id>`)
//   unassign → quedan «Sin materia» (`?tasks=unassign`)
// Sin opción, el backend responde 409 si la materia tiene tareas.
export type DeleteSubjectOptions = { tasks: 'merge'; intoSubjectId: string } | { tasks: 'unassign' }

// DELETE /api/subjects/:id → 204 sin cuerpo. Las opciones van en la QUERY, no en
// el cuerpo (contrato § 1.4).
export function deleteSubject(id: string, options?: DeleteSubjectOptions): Promise<ApiResult<void>> {
  let query = ''
  if (options?.tasks === 'merge') query = `?tasks=merge&into=${encodeURIComponent(options.intoSubjectId)}`
  if (options?.tasks === 'unassign') query = '?tasks=unassign'
  return requestNoContent(`/subjects/${encodeURIComponent(id)}${query}`, { method: 'DELETE' })
}
