import type { Subject } from '../types'
import { request } from './client'

// GET /api/subjects → 200 con la lista de materias. Antes estaban copiadas a
// mano en el frontend (data/subjects.ts); ahora el backend es la única fuente
// de verdad y no pueden desincronizarse.
export function getSubjects(): Promise<Subject[]> {
  return request<Subject[]>('/subjects')
}
