// =============================================================================
// api/health.ts — ¿Responde el servidor? (pantalla 51 «Sin conexión»)
// =============================================================================
// GET /api/health es la ruta más barata del backend: no toca la base de datos
// ni necesita cuenta. Si responde 2xx, hay conexión; cualquier otra cosa
// (servidor apagado, el proxy de nginx/Vite responde 502, sin red) cuenta como
// «sin conexión».
// Con datos simulados (VITE_USE_MOCKS=true) no hay servidor que comprobar.
// -----------------------------------------------------------------------------

import { request } from './client'
import { USE_MOCKS } from './mode'

// Si el servidor no contesta en este tiempo, lo damos por caído. Sin límite,
// una conexión que se queda colgada (p. ej. un proxy esperando a un backend
// parado) dejaría la app en «Comprobando conexión…» hasta un minuto.
export const HEALTH_TIMEOUT_MS = 5_000

export async function checkServerHealth(): Promise<boolean> {
  if (USE_MOCKS) return true
  // AbortSignal.timeout cancela la petición pasado el plazo; `request` lo
  // convierte en un error de red (Result con ok: false), nunca en excepción.
  const result = await request<{ status: string }>('/health', { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) })
  return result.ok
}
