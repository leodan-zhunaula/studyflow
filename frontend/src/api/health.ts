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

export async function checkServerHealth(): Promise<boolean> {
  if (USE_MOCKS) return true
  const result = await request<{ status: string }>('/health')
  return result.ok
}
