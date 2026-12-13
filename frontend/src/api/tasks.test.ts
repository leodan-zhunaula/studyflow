import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TaskFormValues } from '../types'
import { createTask } from './tasks'

function mockFetch() {
  const fake = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response('{}', { status: 201 })))
  vi.stubGlobal('fetch', fake)
  return fake
}

const body = (fake: ReturnType<typeof mockFetch>) => JSON.parse(String(fake.mock.calls[0][1]?.body))

afterEach(() => vi.unstubAllGlobals())

const base: TaskFormValues = { title: 'Informe', description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null }

describe('createTask — cuerpo enviado', () => {
  it('con solo el título: materia, fecha y hora van como null', async () => {
    const fake = mockFetch()
    await createTask(base)
    expect(body(fake)).toEqual(base)
  })

  it('envía fecha y hora cuando existen', async () => {
    const fake = mockFetch()
    await createTask({ ...base, subjectId: 'bd', dueDate: '2026-11-20', dueTime: '21:00' })
    expect(body(fake)).toMatchObject({ subjectId: 'bd', dueDate: '2026-11-20', dueTime: '21:00' })
  })

  it('nunca envía una hora sin fecha (el backend respondería 400)', async () => {
    const fake = mockFetch()
    await createTask({ ...base, dueDate: null, dueTime: '21:00' })
    expect(body(fake).dueTime).toBeNull()
  })

  it('solo envía los campos del contrato, aunque el objeto traiga más (p. ej. al editar)', async () => {
    const fake = mockFetch()
    await createTask({ ...base, id: 'x', completed: true } as TaskFormValues)
    expect(Object.keys(body(fake)).sort()).toEqual(['description', 'dueDate', 'dueTime', 'priority', 'subjectId', 'title'])
  })
})
