import { afterEach, describe, expect, it, vi } from 'vitest'
import { getReviewItems, resolveReviewItem } from './review'
import { getTask } from './tasks'

function mockFetch(response: Response) {
  const fake = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(response))
  vi.stubGlobal('fetch', fake)
  return fake
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('api de Revisión (contrato § 3.6)', () => {
  it('GET /review sin filtro y con filtro por tipo', async () => {
    const fake = mockFetch(json(200, []))
    await getReviewItems()
    expect(fake.mock.calls[0][0]).toBe('/api/review')
    await getReviewItems('changed')
    expect(fake.mock.calls[1][0]).toBe('/api/review?type=changed')
  })

  it('resolve envía la acción como JSON y devuelve { resolved, task }', async () => {
    const fake = mockFetch(json(200, { resolved: { id: 'r1' }, task: null }))
    const result = await resolveReviewItem('r1', { action: 'keepOne', keepTaskId: 't9' })
    expect(fake.mock.calls[0][0]).toBe('/api/review/r1/resolve')
    expect(fake.mock.calls[0][1]?.method).toBe('POST')
    expect(JSON.parse(String(fake.mock.calls[0][1]?.body))).toEqual({ action: 'keepOne', keepTaskId: 't9' })
    expect(result).toEqual({ ok: true, value: { resolved: { id: 'r1' }, task: null } })
  })

  it.each([
    [404, 'No existe ese aviso.'],
    [409, 'Ese aviso ya se resolvió.'],
    [400, 'La acción no corresponde a este tipo.'],
  ])('un %s llega como error con el mensaje del backend', async (status, message) => {
    mockFetch(json(status, { error: message }))
    expect(await resolveReviewItem('r1', { action: 'keep' })).toEqual({ ok: false, error: { status, message } })
  })

  it('codifica el id en la ruta', async () => {
    const fake = mockFetch(json(200, { resolved: {}, task: null }))
    await resolveReviewItem('a/b', { action: 'keep' })
    expect(fake.mock.calls[0][0]).toBe('/api/review/a%2Fb/resolve')
  })
})

describe('getTask', () => {
  it('pide GET /tasks/:id (las tareas con aviso «ya no está» no salen en la lista)', async () => {
    const fake = mockFetch(json(200, { id: 't1' }))
    expect(await getTask('t1')).toEqual({ ok: true, value: { id: 't1' } })
    expect(fake.mock.calls[0][0]).toBe('/api/tasks/t1')
  })
})
