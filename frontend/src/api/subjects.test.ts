import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteSubject } from './subjects'

// Comprueba la URL exacta que se pide al backend (contrato § 3.3): las opciones
// de borrado viajan en la QUERY, no en el cuerpo.
function mockFetch() {
  const fake = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })))
  vi.stubGlobal('fetch', fake)
  return fake
}

afterEach(() => vi.unstubAllGlobals())

describe('deleteSubject', () => {
  it('sin opciones: DELETE /subjects/:id', async () => {
    const fake = mockFetch()
    await deleteSubject('ing')
    expect(fake).toHaveBeenCalledWith('/api/subjects/ing', expect.objectContaining({ method: 'DELETE' }))
  })

  it('fusionar: ?tasks=merge&into=<id>', async () => {
    const fake = mockFetch()
    await deleteSubject('ing', { tasks: 'merge', intoSubjectId: 'bd' })
    expect(fake).toHaveBeenCalledWith('/api/subjects/ing?tasks=merge&into=bd', expect.objectContaining({ method: 'DELETE' }))
  })

  it('dejar sin materia: ?tasks=unassign', async () => {
    const fake = mockFetch()
    await deleteSubject('ing', { tasks: 'unassign' })
    expect(fake).toHaveBeenCalledWith('/api/subjects/ing?tasks=unassign', expect.objectContaining({ method: 'DELETE' }))
  })

  it('codifica el id de destino', async () => {
    const fake = mockFetch()
    await deleteSubject('ing', { tasks: 'merge', intoSubjectId: 'a&b' })
    expect(fake).toHaveBeenCalledWith('/api/subjects/ing?tasks=merge&into=a%26b', expect.anything())
  })

  it('un 409 llega como error con el mensaje del backend', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ error: 'Tiene 2 tareas' }), { status: 409 }))))
    expect(await deleteSubject('ing')).toEqual({ ok: false, error: { status: 409, message: 'Tiene 2 tareas' } })
  })
})
