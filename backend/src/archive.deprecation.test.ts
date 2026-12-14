// =============================================================================
// archive.deprecation.test.ts — CP-006: el archivo de 2 días está obsoleto
// =============================================================================
// Las dos rutas del archivo v0.2 siguen respondiendo (el frontend actual las usa)
// pero avisan con las cabeceras `Deprecation` y `Link` hacia Revisión, y la
// sincronización ya no archiva nada nuevo.
// -----------------------------------------------------------------------------
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createInMemoryRepositories } from './repositories/index.js'

describe('CP-006 · rutas del archivo v0.2', () => {
  it('GET /api/tasks/archived responde con cabecera Deprecation y enlace a Revisión', async () => {
    const res = await request(createApp()).get('/api/tasks/archived')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
    expect(res.headers.deprecation).toBe('true')
    expect(res.headers.link).toBe('</api/review>; rel="successor-version"')
  })

  it('POST /api/tasks/:id/confirm también la lleva (aunque responda 404/409)', async () => {
    const app = createApp()
    const missing = await request(app).post('/api/tasks/no-existe/confirm')
    expect(missing.status).toBe(404)
    expect(missing.headers.deprecation).toBe('true')
    const notArchived = await request(app).post('/api/tasks/task-1/confirm')
    expect(notArchived.status).toBe(409)
    expect(notArchived.headers.deprecation).toBe('true')
  })

  it('el resto de rutas NO se marcan como obsoletas', async () => {
    const app = createApp()
    for (const path of ['/api/tasks', '/api/tasks/task-1', '/api/subjects', '/api/review', '/api/moodle/status', '/api/settings']) {
      expect((await request(app).get(path)).headers.deprecation, path).toBeUndefined()
    }
  })

  it('sigue funcionando para datos antiguos: una tarea ya archivada se lista y se puede confirmar', async () => {
    const repos = createInMemoryRepositories()
    await repos.tasks.update('00000000-0000-4000-8000-000000000001', 'task-1', { archivedAt: '2026-10-30T10:00:00.000Z' })
    const app = createApp(repos)
    const list = await request(app).get('/api/tasks/archived')
    expect(list.body.map((t: { id: string }) => t.id)).toEqual(['task-1'])
    expect((await request(app).post('/api/tasks/task-1/confirm')).status).toBe(200)
  })
})
