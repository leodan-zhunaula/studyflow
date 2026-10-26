import { afterEach, describe, expect, it, vi } from 'vitest'
import { NETWORK_ERROR_MESSAGE, request, requestNoContent } from './client'

// No queremos un servidor real en las pruebas: sustituimos `fetch` por una
// función falsa ("mock") que responde lo que cada prueba necesite.
function mockFetch(response: Response | Error) {
  const fake = vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
  vi.stubGlobal('fetch', fake)
  return fake
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('request', () => {
  it('2xx con JSON → ok con el valor', async () => {
    const fake = mockFetch(json(200, [{ id: 'a' }]))
    const result = await request<Array<{ id: string }>>('/tasks')
    expect(result).toEqual({ ok: true, value: [{ id: 'a' }] })
    expect(fake).toHaveBeenCalledWith('/api/tasks', expect.objectContaining({ headers: { 'Content-Type': 'application/json' } }))
  })

  it('4xx con { error } → err con el mensaje del backend y su código', async () => {
    mockFetch(json(404, { error: 'No se encontró la tarea' }))
    const result = await request('/tasks/x')
    expect(result).toEqual({ ok: false, error: { status: 404, message: 'No se encontró la tarea' } })
  })

  it('error con cuerpo que no es JSON → mensaje genérico con el código', async () => {
    mockFetch(new Response('<html>Bad Gateway</html>', { status: 502 }))
    const result = await request('/tasks')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error.status).toBe(502)
      expect(result.error.message).toContain('502')
    }
  })

  it('sin conexión (fetch rechaza) → err con status 0, sin lanzar', async () => {
    mockFetch(new TypeError('Failed to fetch'))
    const result = await request('/tasks')
    expect(result).toEqual({ ok: false, error: { status: 0, message: NETWORK_ERROR_MESSAGE } })
  })

  it('2xx pero el cuerpo no es JSON → err', async () => {
    mockFetch(new Response('no soy json', { status: 200 }))
    const result = await request('/tasks')
    expect(result.ok).toBe(false)
  })
})

describe('requestNoContent', () => {
  it('204 → ok sin valor', async () => {
    mockFetch(new Response(null, { status: 204 }))
    expect(await requestNoContent('/tasks/a', { method: 'DELETE' })).toEqual({ ok: true, value: undefined })
  })

  it('404 → err con el mensaje del backend', async () => {
    mockFetch(json(404, { error: 'No existe' }))
    const result = await requestNoContent('/tasks/a', { method: 'DELETE' })
    expect(result).toEqual({ ok: false, error: { status: 404, message: 'No existe' } })
  })
})
