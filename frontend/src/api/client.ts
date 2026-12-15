// =============================================================================
// api/client.ts — utilidades comunes para hablar con la API REST
// =============================================================================
// `fetch` es la función del navegador para hacer peticiones HTTP. Dos detalles
// que confunden al principio:
// 1. fetch SOLO falla (rechaza la promesa) si no hay conexión. Un 400 o un 404
//    NO lanzan error: hay que mirar `response.ok` (true si el código es 2xx).
// 2. El cuerpo se lee aparte con `response.json()`, que también es asíncrono.
//
// PATRÓN RESULT: estas funciones NUNCA lanzan. Todo lo que puede salir mal
// (sin conexión, 4xx/5xx, cuerpo que no es JSON) se convierte en
// `{ ok: false, error }`. Quien llama no necesita try/catch, y TypeScript no
// le deja usar el dato sin comprobar antes `result.ok`.
//
// Las rutas empiezan por `/api`: el proxy de Vite (vite.config.ts) las reenvía
// al backend.
// -----------------------------------------------------------------------------

import { err, ok, type Result } from '../utils/result'

export const API_URL = '/api'

// Error de la API como DATO (un objeto simple), no como excepción.
// `status` es el código HTTP para distinguir, p. ej., un 404 de un 500.
// Usamos 0 cuando ni siquiera hubo respuesta (servidor apagado, sin red).
export interface ApiError {
  status: number
  message: string
}

// Atajo: el resultado de cualquier llamada a la API.
export type ApiResult<T> = Result<T, ApiError>

// Aviso global: «el servidor no responde». `useServerStatus` lo escucha y comprueba la conexión AL MOMENTO
// (sin esperar a su sondeo de 30 s), para que el aviso «Sin conexión» salga en cuanto una acción falla.
export const SERVER_UNREACHABLE_EVENT = 'studyflow:server-unreachable'
// OJO: la propia comprobación `/health` NO avisa (si lo hiciera, un fallo suyo pediría otra comprobación y así sin fin).
function announceUnreachable(path: string) {
  if (path !== '/health' && typeof window !== 'undefined') window.dispatchEvent(new Event(SERVER_UNREACHABLE_EVENT))
}

// El backend nombra el id en sus 404 («No se encontró la tarea con id: '25d1…'»). Una persona no debe ver
// un id: se quita y se explica la causa más probable (otra pestaña o dispositivo lo borró).
export function friendlyNotFound(message: string): string {
  const base = message.replace(/\s*con id:\s*'[^']*'/i, '').replace(/[.\s]+$/, '')
  return `${base}. Puede que se haya borrado desde otro lugar.`
}

export const NETWORK_ERROR_MESSAGE = 'No se pudo conectar con el servidor. ¿Está encendido el backend?'

// Lee el cuerpo de error del backend, que siempre tiene la forma
// { "error": "mensaje" }. Si el cuerpo no es JSON (p. ej. el backend está
// apagado y responde el proxy de Vite), usamos un mensaje genérico.
async function toApiError(response: Response, path: string): Promise<ApiError> {
  const body = await response.json().catch(() => null)
  const raw = typeof body?.error === 'string' ? body.error : `Error del servidor (${response.status}). ¿Está encendido el backend?`
  const message = response.status === 404 && /con id:/i.test(raw) ? friendlyNotFound(raw) : raw
  // 502/503/504 = el servidor (o el proxy delante) no está disponible.
  if ([502, 503, 504].includes(response.status)) announceUnreachable(path)
  return { status: response.status, message }
}

// Hace la petición y separa éxito (2xx) de fallo. Es la ÚNICA función que
// toca fetch y el único sitio con try/catch: aquí convertimos el mundo de las
// excepciones al mundo de Result.
async function send(path: string, options: RequestInit): Promise<ApiResult<Response>> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
    if (!response.ok) return err(await toApiError(response, path))
    return ok(response)
  } catch {
    // fetch rechaza cuando no hay conexión con el servidor.
    announceUnreachable(path)
    return err({ status: 0, message: NETWORK_ERROR_MESSAGE })
  }
}

// Petición que DEVUELVE un JSON. `<T>` es un GENÉRICO: un "tipo parámetro".
// Quien llama decide qué tipo espera, p. ej. request<Task[]>('/tasks').
// Ojo: TypeScript confía en nosotros; no comprueba que el servidor de verdad
// devuelva ese tipo (por eso el contrato con el backend importa tanto).
export async function request<T>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
  const sent = await send(path, options)
  // Si falló, reenviamos el MISMO error hacia arriba.
  if (!sent.ok) return sent

  try {
    return ok((await sent.value.json()) as T)
  } catch {
    // Respondió 2xx pero el cuerpo no es JSON válido.
    return err({ status: sent.value.status, message: 'La respuesta del servidor no es válida.' })
  }
}

// Petición SIN cuerpo de respuesta, como un DELETE que responde 204.
export async function requestNoContent(path: string, options: RequestInit = {}): Promise<ApiResult<void>> {
  const sent = await send(path, options)
  return sent.ok ? ok(undefined) : sent
}
