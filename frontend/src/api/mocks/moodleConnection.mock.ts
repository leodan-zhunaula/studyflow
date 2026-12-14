import type { MoodleConnection } from '../../settings/types'
import { err, ok } from '../../utils/result'
import type { ApiResult } from '../client'

// =============================================================================
// api/mocks/moodleConnection.mock.ts — /api/moodle/connection simulado
// =============================================================================
// MOCK hasta que el backend implemente PUT/DELETE /api/moodle/connection y
// POST /api/moodle/connection/test (hito 3 del plan; contrato § 3.5).
//
// Imita la regla de seguridad más importante del contrato: la URL es de SOLO
// ESCRITURA. Se guarda aquí dentro (variable privada del módulo) y NINGUNA
// función la devuelve: las respuestas solo traen el dominio.
// -----------------------------------------------------------------------------

// Mensaje cuando la URL no sirve (contrato: «explica cómo obtener la correcta»).
const INVALID_URL_MESSAGE =
  'No pudimos leer un calendario en esa URL. En Moodle abre Calendario › Importar o exportar calendarios › Exportar calendario, pulsa «Obtener URL del calendario» y copia el enlace completo.'

let savedUrl: string | null = null
let connection: MoodleConnection = emptyConnection()

function emptyConnection(): MoodleConnection {
  return {
    configured: false,
    domain: null,
    lastSyncAt: null,
    lastSyncEvents: null,
    lastError: null,
    lastSyncSummary: null,
    reviewCount: 0,
    reviewCounts: { missing: 0, duplicate: 0, changed: 0, subject: 0 },
  }
}

export function resetMoodleConnectionMock(): void {
  savedUrl = null
  connection = emptyConnection()
}

// Solo para las pruebas: comprueba que la URL se guardó (y que nunca se devuelve).
export function peekSavedUrlForTests(): string | null {
  return savedUrl
}

// ¿Parece el enlace de exportación de un calendario de Moodle? Debe ser https y
// terminar en .ics o apuntar a export_execute.php (el endpoint real de Moodle).
function parseCalendarUrl(raw: string): { domain: string } | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.hostname === '') return null
  const looksLikeCalendar = url.pathname.endsWith('.ics') || url.pathname.includes('export_execute.php')
  return looksLikeCalendar ? { domain: url.hostname } : null
}

const FAKE_EVENTS = 24

export async function getMoodleConnectionMock(): Promise<ApiResult<MoodleConnection>> {
  return ok({ ...connection })
}

// PUT /api/moodle/connection → 200 MoodleConnection; 400 y conserva la URL anterior.
export async function saveMoodleUrlMock(url: string): Promise<ApiResult<MoodleConnection>> {
  const parsed = parseCalendarUrl(url)
  if (!parsed) return err({ status: 400, message: INVALID_URL_MESSAGE })
  savedUrl = url.trim()
  connection = { ...emptyConnection(), configured: true, domain: parsed.domain, lastSyncEvents: FAKE_EVENTS }
  return ok({ ...connection })
}

// POST /api/moodle/connection/test → { ok, events }. Con `url` prueba esa; sin ella, la guardada.
export async function testMoodleConnectionMock(url?: string): Promise<ApiResult<{ ok: true; events: number }>> {
  const target = url ?? savedUrl
  if (target === null) return err({ status: 503, message: 'Todavía no hay un calendario de Moodle conectado.' })
  if (!parseCalendarUrl(target)) return err({ status: 502, message: INVALID_URL_MESSAGE })
  return ok({ ok: true, events: FAKE_EVENTS })
}

// DELETE /api/moodle/connection → 204. Borra la URL; las tareas importadas se quedan.
export async function disconnectMoodleMock(): Promise<ApiResult<void>> {
  savedUrl = null
  connection = emptyConnection()
  return ok(undefined)
}
