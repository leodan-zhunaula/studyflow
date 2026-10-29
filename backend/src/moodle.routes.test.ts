import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createInMemoryRepositories } from './repositories/index.js'

const URL_WITH_TOKEN = 'https://moodle.ejemplo.edu/export?authtoken=SECRETO123'

describe('API de Moodle', () => {
  it('GET /status indica si hay URL configurada y nunca la devuelve', async () => {
    const on = await request(createApp(createInMemoryRepositories(), { moodleIcalUrl: URL_WITH_TOKEN })).get('/api/moodle/status')
    const off = await request(createApp(createInMemoryRepositories(), { moodleIcalUrl: '' })).get('/api/moodle/status')
    expect(on.body).toEqual({ configured: true })
    expect(off.body).toEqual({ configured: false })
  })

  it('POST /sync sin configurar → 503 con { error }', async () => {
    const res = await request(createApp(createInMemoryRepositories(), { moodleIcalUrl: '' })).post('/api/moodle/sync')
    expect(res.status).toBe(503)
    expect(res.body).toEqual({ error: expect.any(String) })
  })

  it('POST /sync importa tareas visibles en GET /tasks y no filtra el token', async () => {
    const feed = await request(createApp(createInMemoryRepositories(), { enableDevRoutes: true })).get('/api/dev/moodle-sample.ics')
    expect(feed.status).toBe(200)

    const app = createApp(createInMemoryRepositories(), { moodleIcalUrl: URL_WITH_TOKEN, moodleFetcher: async () => feed.text })
    const sync = await request(app).post('/api/moodle/sync')
    expect(sync.status).toBe(200)
    expect(sync.body.created).toBe(4)
    expect(JSON.stringify(sync.body)).not.toContain('SECRETO123')

    const tasks = await request(app).get('/api/tasks')
    expect(tasks.body.filter((t: { source: string }) => t.source === 'moodle')).toHaveLength(4)
  })

  it('la ruta de feed falso no existe en producción', async () => {
    const res = await request(createApp(createInMemoryRepositories(), { enableDevRoutes: false })).get('/api/dev/moodle-sample.ics')
    expect(res.status).toBe(404)
  })
})
