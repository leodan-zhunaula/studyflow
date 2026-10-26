import type { Subject } from '../types'
import { API_URL, request, throwApiError } from './client'

// GET /api/subjects → lista de materias/etiquetas
export function getSubjects(): Promise<Subject[]> {
  return request<Subject[]>('/subjects')
}

// POST /api/subjects → crear nueva materia/etiqueta
export function createSubject(data: { name: string; color?: string }): Promise<Subject> {
  return request<Subject>('/subjects', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

// PUT /api/subjects/:id → actualizar materia/etiqueta
export function updateSubject(id: string, data: { name?: string; color?: string }): Promise<Subject> {
  return request<Subject>(`/subjects/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  })
}

// DELETE /api/subjects/:id → borrar materia/etiqueta
export async function deleteSubject(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/subjects/${id}`, {
    method: 'DELETE',
  })

  if (!response.ok) {
    return throwApiError(response)
  }
}
