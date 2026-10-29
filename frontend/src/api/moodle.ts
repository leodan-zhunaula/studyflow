import { request, type ApiResult } from './client'

// =============================================================================
// api/moodle.ts — endpoints de /api/moodle
// =============================================================================
// El token de Moodle vive SOLO en el backend (backend/.env). Desde aquí nunca
// se envía ni se recibe: el navegador únicamente pide "sincroniza" y el backend
// descarga el calendario por su cuenta.
// -----------------------------------------------------------------------------

export interface MoodleStatus {
  configured: boolean
}

export interface SyncSummary {
  created: number
  skipped: number
  subjectsCreated: number
}

// GET /api/moodle/status → { configured } (¿hay URL de calendario en el backend?)
export function getMoodleStatus(): Promise<ApiResult<MoodleStatus>> {
  return request<MoodleStatus>('/moodle/status')
}

// POST /api/moodle/sync → resumen de lo importado. Es POST porque crea tareas.
export function syncMoodle(): Promise<ApiResult<SyncSummary>> {
  return request<SyncSummary>('/moodle/sync', { method: 'POST' })
}
