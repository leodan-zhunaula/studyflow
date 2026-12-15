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
  // 'sample' = feed falso local de pruebas; 'real' = tu calendario de Moodle.
  mode: 'sample' | 'real' | null
  // Por qué la configuración no sirve (sin datos sensibles), o null si está bien.
  problem: string | null
}

export interface SyncSummary {
  // Eventos leídos del calendario.
  processed: number
  created: number
  // Ya existían y Moodle trajo cambios (título, descripción, fecha o materia).
  updated: number
  // Ya existían sin cambios.
  skipped: number
  // Tareas que borraste a mano: no se vuelven a crear.
  dismissed: number
  // Dejaron de venir en el calendario y pasaron al archivo.
  archived: number
  // Estaban archivadas y volvieron a aparecer.
  restored: number
  // De las tareas creadas, las que llegaron sin fecha o sin descripción.
  incomplete: number
  subjectsCreated: number
  // v0.4: avisos de Revisión NUEVOS de esta sincronización (no los abiertos en total) y
  // duplicados exactos que se descartaron sin avisar. `archived` y `restored` siguen
  // en el JSON pero valen siempre 0 (el archivo de 2 días se reemplazó por Revisión).
  review: { missing: number; duplicate: number; changed: number; subject: number; returned: number }
  duplicatesDiscarded: number
}

// GET /api/moodle/status → ¿hay calendario configurado y de qué tipo?
export function getMoodleStatus(): Promise<ApiResult<MoodleStatus>> {
  return request<MoodleStatus>('/moodle/status')
}

// POST /api/moodle/sync → resumen de lo importado. Es POST porque crea y
// actualiza tareas y puede abrir avisos de Revisión; ya no archiva tareas.
export function syncMoodle(): Promise<ApiResult<SyncSummary>> {
  return request<SyncSummary>('/moodle/sync', { method: 'POST' })
}
