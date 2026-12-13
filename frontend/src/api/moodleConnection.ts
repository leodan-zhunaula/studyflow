import type { MoodleConnection } from '../settings/types'
import { request, requestNoContent, type ApiResult } from './client'
import { USE_MOCKS } from './mode'
import {
  disconnectMoodleMock,
  getMoodleConnectionMock,
  saveMoodleUrlMock,
  testMoodleConnectionMock,
} from './mocks/moodleConnection.mock'

// =============================================================================
// api/moodleConnection.ts — conexión con Moodle (contrato § 3.5)
// =============================================================================
// La URL del calendario lleva un token personal: es de SOLO ESCRITURA. Estas
// funciones la ENVÍAN (saveMoodleUrl, testMoodleConnection) pero ninguna la
// recibe: el backend solo devuelve el dominio. El frontend tampoco la guarda en
// ningún sitio (ni localStorage ni estado global).
// -----------------------------------------------------------------------------

// GET /api/moodle/status (NUEVO: pasa a devolver MoodleConnection)
export function getMoodleConnection(): Promise<ApiResult<MoodleConnection>> {
  return USE_MOCKS ? getMoodleConnectionMock() : request<MoodleConnection>('/moodle/status')
}

// PUT /api/moodle/connection → 200 MoodleConnection; 400 con un mensaje que
// explica cómo obtener la URL correcta (y la anterior se conserva).
export function saveMoodleUrl(url: string): Promise<ApiResult<MoodleConnection>> {
  return USE_MOCKS ? saveMoodleUrlMock(url) : request<MoodleConnection>('/moodle/connection', { method: 'PUT', body: JSON.stringify({ url }) })
}

// POST /api/moodle/connection/test → 200 { ok, events }. Sin `url` prueba la guardada.
export function testMoodleConnection(url?: string): Promise<ApiResult<{ ok: true; events: number }>> {
  if (USE_MOCKS) return testMoodleConnectionMock(url)
  return request<{ ok: true; events: number }>('/moodle/connection/test', {
    method: 'POST',
    body: JSON.stringify(url === undefined ? {} : { url }),
  })
}

// DELETE /api/moodle/connection → 204. Las tareas importadas se quedan.
export function disconnectMoodle(): Promise<ApiResult<void>> {
  return USE_MOCKS ? disconnectMoodleMock() : requestNoContent('/moodle/connection', { method: 'DELETE' })
}
