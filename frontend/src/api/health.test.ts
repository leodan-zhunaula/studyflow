import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkServerHealth, HEALTH_TIMEOUT_MS } from './health'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('checkServerHealth', () => {
  it('true si /api/health responde 2xx', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await checkServerHealth()).toBe(true)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/health')
  })

  it('false si el proxy responde 502 (backend apagado)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })))
    expect(await checkServerHealth()).toBe(false)
  })

  it('false si no hay red', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await checkServerHealth()).toBe(false)
  })

  it(`false si no contesta en ${HEALTH_TIMEOUT_MS} ms: la petición lleva un límite de tiempo`, async () => {
    // fetch «colgado» que solo termina cuando se aborta su señal.
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          if (init.signal?.aborted) reject(init.signal.reason)
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => AbortSignal.abort(new DOMException('t', 'TimeoutError')))
    expect(await checkServerHealth()).toBe(false)
    expect(timeout).toHaveBeenCalledWith(HEALTH_TIMEOUT_MS)
    timeout.mockRestore()
  })
})
