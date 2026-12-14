import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createInMemoryRepositories } from './repositories/index.js'
import { FeedError } from './services/ics.downloader.js'

const TOKEN = 'SECRETO123'
const URL_WITH_TOKEN = `https://moodle.ejemplo.edu/export?authtoken=${TOKEN}`

describe('API de Moodle', () => {
  it('GET /status indica si hay URL configurada, su modo, y nunca la devuelve', async () => {
    const real = await request(createApp(createInMemoryRepositories(), { moodleIcalUrl: URL_WITH_TOKEN })).get('/api/moodle/status')
    const sample = await request(
      createApp(createInMemoryRepositories(), { moodleIcalUrl: 'http://localhost:3000/api/dev/moodle-sample.ics', enableDevRoutes: true }),
    ).get('/api/moodle/status')
    const off = await request(createApp(createInMemoryRepositories(), { moodleIcalUrl: '' })).get('/api/moodle/status')

    expect(real.body).toMatchObject({ configured: true, domain: 'moodle.ejemplo.edu', mode: 'real', problem: null })
    expect(sample.body).toMatchObject({ configured: true, domain: 'localhost', mode: 'sample', problem: null })
    expect(off.body).toMatchObject({ configured: false, domain: null, mode: null, problem: null })
    expect(JSON.stringify([real.body, sample.body, off.body])).not.toContain(TOKEN)
  })

  it('GET /status avisa si la URL configurada no está permitida (http remoto)', async () => {
    const res = await request(
      createApp(createInMemoryRepositories(), { moodleIcalUrl: `http://moodle.ejemplo.edu/export?authtoken=${TOKEN}` }),
    ).get('/api/moodle/status')
    expect(res.body).toMatchObject({ configured: true, mode: null, problem: expect.any(String) })
    expect(JSON.stringify(res.body)).not.toContain(TOKEN)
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
    expect(sync.body).toEqual({ processed: 4, created: 4, updated: 0, dismissed: 0, archived: 0, restored: 0, skipped: 0, incomplete: 1, subjectsCreated: 0, review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 }, duplicatesDiscarded: 0 })
    expect(JSON.stringify(sync.body)).not.toContain(TOKEN)

    const tasks = await request(app).get('/api/tasks')
    expect(tasks.body.filter((t: { source: string }) => t.source === 'moodle')).toHaveLength(4)
  })

  it('POST /sync usa MOODLE_COURSE_NAMES para poner nombre a las materias', async () => {
    const feed = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:Entrega\r\nCATEGORIES:CODIGO_X\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: URL_WITH_TOKEN,
      moodleFetcher: async () => feed,
      moodleCourseNames: 'CODIGO_X=Inteligencia de Negocios',
    })
    const sync = await request(app).post('/api/moodle/sync')
    expect(sync.body.subjectsCreated).toBe(1)
    const subjects = await request(app).get('/api/subjects')
    expect(subjects.body.map((s: { name: string }) => s.name)).toContain('Inteligencia de Negocios')
  })

  it('POST /sync con la descarga fallida → error legible sin URL ni token', async () => {
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: URL_WITH_TOKEN,
      moodleFetcher: async () => {
        throw new FeedError('timeout')
      },
    })
    const res = await request(app).post('/api/moodle/sync')
    expect(res.status).toBe(504)
    expect(res.body).toEqual({ error: expect.any(String) })
    expect(JSON.stringify(res.body)).not.toContain(TOKEN)
  })

  it('la ruta de feed falso no existe en producción', async () => {
    const res = await request(createApp(createInMemoryRepositories(), { enableDevRoutes: false })).get('/api/dev/moodle-sample.ics')
    expect(res.status).toBe(404)
  })
})
