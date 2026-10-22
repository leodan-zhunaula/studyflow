// =============================================================================
// api/client.ts — utilidades comunes para hablar con la API REST
// =============================================================================
// `fetch` es la función del navegador para hacer peticiones HTTP. Dos detalles
// que confunden al principio:
// 1. fetch SOLO falla (rechaza la promesa) si no hay conexión. Un 400 o un 404
//    NO lanzan error: hay que mirar `response.ok` (true si el código es 2xx).
// 2. El cuerpo se lee aparte con `response.json()`, que también es asíncrono.
//
// Las rutas empiezan por `/api`: el proxy de Vite (vite.config.ts) las reenvía
// al backend.
// -----------------------------------------------------------------------------

export const API_URL = '/api'

// Error con el código HTTP, para que quien lo reciba pueda distinguir, por
// ejemplo, un 404 (no existe) de un 500 (falla del servidor).
export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

// Lee el cuerpo de error del backend, que siempre tiene la forma
// { "error": "mensaje" }, y lanza un ApiError con ese mensaje.
// `Promise<never>`: la función NUNCA termina normalmente, siempre lanza.
export async function throwApiError(response: Response): Promise<never> {
  // Si el cuerpo no es JSON (p. ej. el backend está apagado y responde el
  // proxy de Vite), usamos un mensaje genérico en vez de romper al parsear.
  const body = await response.json().catch(() => null)
  const message =
    typeof body?.error === 'string'
      ? body.error
      : `Error del servidor (${response.status}). ¿Está encendido el backend?`
  throw new ApiError(message, response.status)
}

// Convierte cualquier error en un texto apto para mostrar al usuario.
// `unknown`: en un catch, TypeScript no sabe qué se lanzó (puede ser cualquier
// cosa), así que hay que comprobarlo antes de usarlo.
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  // fetch lanza TypeError cuando no hay conexión con el servidor.
  if (err instanceof TypeError) return 'No se pudo conectar con el servidor.'
  if (err instanceof Error) return err.message
  return 'Ocurrió un error inesperado.'
}

// Petición que DEVUELVE un JSON. `<T>` es un GENÉRICO: un "tipo parámetro".
// Quien llama decide qué tipo espera, p. ej. request<Task[]>('/tasks').
// Ojo: TypeScript confía en nosotros; no comprueba que el servidor de verdad
// devuelva ese tipo (por eso el contrato con el backend importa tanto).
export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })

  if (!response.ok) {
    return throwApiError(response)
  }

  // Solo para respuestas CON cuerpo. Un 204 No Content no tiene JSON que leer.
  return response.json() as Promise<T>
}
