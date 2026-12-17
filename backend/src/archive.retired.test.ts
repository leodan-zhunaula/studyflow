// =============================================================================
// archive.retired.test.ts — CP-006 paso B: el archivo de 2 días (v0.2) ya NO existe
// =============================================================================
// El frontend dejó de usar GET /api/tasks/archived y POST /api/tasks/:id/confirm (Q-09, 2026-12-14),
// así que se retiraron junto con Task.archivedAt y SyncSummary.archived / restored.
// Lo que antes se archivaba ahora va a Revisión («Ya no está en Moodle»).
// -----------------------------------------------------------------------------

import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'

describe('CP-006 · endpoints retirados', () => {
  const app = createApp()

  it('GET /api/tasks/archived ya no es una ruta: se lee como el id «archived» (404)', async () => {
    const res = await request(app).get('/api/tasks/archived')
    expect(res.status).toBe(404)
    expect(res.headers.deprecation).toBeUndefined()
  })

  it('POST /api/tasks/:id/confirm → 404 (ruta inexistente)', async () => {
    expect((await request(app).post('/api/tasks/task-1/confirm')).status).toBe(404)
  })

  it('la tarea ya no trae archivedAt; confirmedAt sigue (es el «conservada el…» de Revisión)', async () => {
    const res = await request(app).get('/api/tasks/task-1')
    expect(res.status).toBe(200)
    expect(res.body).not.toHaveProperty('archivedAt')
    expect(res.body).toHaveProperty('confirmedAt', null)
  })

  it('la lista de tareas tampoco', async () => {
    const res = await request(app).get('/api/tasks')
    expect(res.body.length).toBeGreaterThan(0)
    expect(res.body.every((t: object) => !('archivedAt' in t))).toBe(true)
  })
})
