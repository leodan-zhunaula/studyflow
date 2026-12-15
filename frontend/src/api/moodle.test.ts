import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMoodleCourses, putMoodleCourse } from './moodle'

function mockFetch(body: unknown = {}, status = 200) {
  const fake = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(JSON.stringify(body), { status })))
  vi.stubGlobal('fetch', fake)
  return fake
}
afterEach(() => vi.unstubAllGlobals())

describe('reglas por curso de Moodle (contrato § 3.5)', () => {
  it('GET /moodle/courses devuelve las reglas', async () => {
    const fake = mockFetch([{ code: 'REDES-301', subjectId: null, policy: 'assign' }])
    const result = await getMoodleCourses()
    expect(String(fake.mock.calls[0][0])).toMatch(/\/moodle\/courses$/)
    expect(result.ok && result.value[0].code).toBe('REDES-301')
  })

  it('PUT /moodle/courses/:code envía subjectId y policy y codifica el código', async () => {
    const fake = mockFetch({ code: 'A B/1', subjectId: 'x', policy: 'recreate' })
    await putMoodleCourse('A B/1', { subjectId: 'x', policy: 'recreate' })
    expect(String(fake.mock.calls[0][0])).toMatch(/\/moodle\/courses\/A%20B%2F1$/)
    expect(fake.mock.calls[0][1]?.method).toBe('PUT')
    expect(JSON.parse(String(fake.mock.calls[0][1]?.body))).toEqual({ subjectId: 'x', policy: 'recreate' })
  })

  it('subjectId null («Sin materia») se envía como null, no se omite', async () => {
    const fake = mockFetch()
    await putMoodleCourse('X', { subjectId: null, policy: 'assign' })
    expect(JSON.parse(String(fake.mock.calls[0][1]?.body))).toEqual({ subjectId: null, policy: 'assign' })
  })

  it('un 400 llega como error con el mensaje del servidor', async () => {
    mockFetch({ error: 'policy no válida', field: 'policy' }, 400)
    const result = await putMoodleCourse('X', { subjectId: null, policy: 'assign' })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error.message).toContain('policy')
  })
})
