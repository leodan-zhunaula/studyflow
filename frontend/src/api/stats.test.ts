import { afterEach, describe, expect, it, vi } from 'vitest'
import { getStats } from './stats'

afterEach(() => vi.unstubAllGlobals())

describe('getStats', () => {
  it('llama a GET /api/stats y devuelve completedTotal y open', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ completedTotal: 7, open: 3 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const result = await getStats()
    expect(result).toEqual({ ok: true, value: { completedTotal: 7, open: 3 } })
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/stats$/)
  })
  it('un error del servidor llega como Result con mensaje, sin lanzar', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Fallo interno' }), { status: 500, headers: { 'Content-Type': 'application/json' } })))
    const result = await getStats()
    expect(result.ok).toBe(false)
  })
})
