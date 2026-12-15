// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NETWORK_ERROR_MESSAGE, SERVER_UNREACHABLE_EVENT, friendlyNotFound, request, requestNoContent } from './client'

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

describe('errores 404 y servidor caído (QA de persistencia)', () => {
  it('un 404 con «con id: …» se muestra sin el id y explica la causa probable', async () => {
    mockFetch(json(404, { error: "No se encontró la tarea con id: '25d1ea55-795e-430b-99c1-32a2dbaa5836'" }))
    const result = await request('/tasks/x')
    expect(!result.ok && result.error.message).toBe('No se encontró la tarea. Puede que se haya borrado desde otro lugar.')
  })

  it('friendlyNotFound deja igual un mensaje sin id (solo añade la explicación)', () => {
    expect(friendlyNotFound('No existe.')).toBe('No existe. Puede que se haya borrado desde otro lugar.')
  })

  it('sin red o con 502/503/504 se avisa al estado del servidor para comprobar AL MOMENTO', async () => {
    const heard = vi.fn()
    window.addEventListener(SERVER_UNREACHABLE_EVENT, heard)
    mockFetch(new TypeError('Failed to fetch'))
    await request('/tasks')
    expect(heard).toHaveBeenCalledTimes(1)
    mockFetch(new Response('', { status: 503 }))
    await request('/tasks')
    expect(heard).toHaveBeenCalledTimes(2)
    window.removeEventListener(SERVER_UNREACHABLE_EVENT, heard)
  })

  it('un error normal (400) o la propia comprobación /health NO disparan el aviso (evita un bucle)', async () => {
    const heard = vi.fn()
    window.addEventListener(SERVER_UNREACHABLE_EVENT, heard)
    mockFetch(json(400, { error: 'Dato inválido' }))
    await request('/tasks')
    mockFetch(new TypeError('Failed to fetch'))
    await request('/health')
    expect(heard).not.toHaveBeenCalled()
    window.removeEventListener(SERVER_UNREACHABLE_EVENT, heard)
  })
})
