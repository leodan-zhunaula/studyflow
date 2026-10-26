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
  return request<Subject>(`/subjects/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// DELETE /api/subjects/:id → 204 sin cuerpo
export function deleteSubject(id: string): Promise<ApiResult<void>> {
  return requestNoContent(`/subjects/${id}`, { method: 'DELETE' })
}
