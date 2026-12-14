// =============================================================================
// module2.blackbox.test.ts — Pruebas de caja negra sobre la API HTTP (Módulo 2)
// =============================================================================
// Evalúan exclusivamente el comportamiento HTTP definido en API_CONTRACT.md
// (§ 2.4, § 2.5, § 3.4, § 3.5), sin inspeccionar repositorios ni servicios internos.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { createInMemoryRepositories } from './repositories/index.js'
import { FeedError } from './services/ics.downloader.js'

const ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
const SECRET_TOKEN = 'TOKEN_SECRETO_DE_MOODLE_999'
const MOODLE_URL = `https://aulavirtual.ejemplo.edu/calendar/export_execute.php?userid=12&authtoken=${SECRET_TOKEN}`
const OTHER_MOODLE_URL = `https://otro.ejemplo.edu/calendar/export_execute.php?userid=34&authtoken=${SECRET_TOKEN}_2`

const VALID_ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:evt-1@moodle',
  'SUMMARY:Entrega proyecto',
  'DTSTART:20261215T235900Z',
  'CATEGORIES:SW_101',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Caja negra: /api/settings', () => {
  it('GET devuelve todos los campos del contrato sin userId; PUT actualiza parcialmente', async () => {
    const app = createApp(createInMemoryRepositories())

    const initial = await request(app).get('/api/settings')
    expect(initial.status).toBe(200)
    expect(initial.body).not.toHaveProperty('userId')
    expect(initial.body).toEqual({
      syncOnOpen: true,
      missingTaskMode: 'keep',
      autoDeleteDays: null,
      autoPriority: false,
      defaultPriority: 'medium',
      timeFormat: '24h',
      timezone: 'America/Guayaquil',
      weekStartsOn: 'monday',
      university: '',
      notificationChannel: 'inApp',
      reminderOffsets: [1440, 60],
      reminderDelivery: { mode: 'fixedTime', time: '20:00' },
      overdueDailyAlert: true,
      syncAlerts: true,
    })

    const updated = await request(app).put('/api/settings').send({
      university: 'UG · Ingeniería de Software',
      timeFormat: '12h',
      timezone: 'Europe/Madrid',
      notificationChannel: 'inAndOut',
      autoPriority: true,
      defaultPriority: 'high',
      reminderOffsets: [120, 30],
      reminderDelivery: { mode: 'window', from: '09:00', to: '21:00' },
      missingTaskMode: 'autoDelete',
      autoDeleteDays: 5,
    })

    expect(updated.status).toBe(200)
    expect(updated.body).toMatchObject({
      university: 'UG · Ingeniería de Software',
      timeFormat: '12h',
      timezone: 'Europe/Madrid',
      notificationChannel: 'inAndOut',
      autoPriority: true,
      defaultPriority: 'high',
      reminderOffsets: [120, 30],
      reminderDelivery: { mode: 'window', from: '09:00', to: '21:00' },
      missingTaskMode: 'autoDelete',
      autoDeleteDays: 5,
    })

    const persisted = await request(app).get('/api/settings')
    expect(persisted.body).toEqual(updated.body)
  })

  it('PUT rechaza datos inválidos con 400 y { error }', async () => {
    const app = createApp(createInMemoryRepositories())

    for (const invalid of [
      { missingTaskMode: 'autoDelete', autoDeleteDays: 2 },
      { timezone: 'Zona/Inventada' },
      { reminderOffsets: [] },
      { reminderOffsets: [-10] },
      { reminderDelivery: { mode: 'window', from: '18:00', to: '09:00' } },
      { timeFormat: '48h' },
    ]) {
      const res = await request(app).put('/api/settings').send(invalid)
      expect(res.status).toBe(400)
      expect(res.body).toMatchObject({ error: expect.any(String) })
    }
  })

  it('aislamiento entre cuentas en /api/settings', async () => {
    const userA = '11111111-1111-4111-8111-111111111111'
    const userB = '22222222-2222-4222-8222-222222222222'
    const repos = createInMemoryRepositories(userA)
    const appA = createApp(repos, { defaultUserId: userA })
    const appB = createApp(repos, { defaultUserId: userB })

    await request(appA).put('/api/settings').send({ university: 'Universidad A', timeFormat: '12h' })
    const bSettings = await request(appB).get('/api/settings')
    expect(bSettings.status).toBe(200)
    expect(bSettings.body.university).toBe('')
    expect(bSettings.body.timeFormat).toBe('24h')
  })
})

describe('Caja negra: /api/moodle/connection y aislamiento', () => {
  it('no existe GET /api/moodle/connection: la URL es de solo escritura (CP-002)', async () => {
    const app = createApp(createInMemoryRepositories(), { moodleIcalUrl: '', moodleEncryptionKey: ENCRYPTION_KEY })
    expect((await request(app).get('/api/moodle/connection')).status).toBe(404)
  })

  it('sin URL configurada: GET /status devuelve configured: false y domain: null; test y sync devuelven 503', async () => {
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
    })

    const conn = await request(app).get('/api/moodle/status')
    expect(conn.status).toBe(200)
    expect(conn.body).toMatchObject({ configured: false, domain: null })

    expect((await request(app).post('/api/moodle/connection/test')).status).toBe(503)
    expect((await request(app).post('/api/moodle/sync')).status).toBe(503)
  })

  it('PUT guarda la URL cifrada, GET /status nunca devuelve la URL ni el token, y DELETE desconecta conservando tareas', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})

    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
      moodleFetcher: async () => VALID_ICS,
    })

    const saved = await request(app).put('/api/moodle/connection').send({ url: MOODLE_URL })
    expect(saved.status).toBe(200)
    expect(saved.body).toMatchObject({
      configured: true,
      domain: 'aulavirtual.ejemplo.edu',
    })
    expect(JSON.stringify(saved.body)).not.toContain(SECRET_TOKEN)
    expect(JSON.stringify(saved.body)).not.toContain('export_execute.php')

    const fetched = await request(app).get('/api/moodle/status')
    expect(fetched.status).toBe(200)
    expect(fetched.body).toMatchObject({ configured: true, domain: 'aulavirtual.ejemplo.edu' })
    expect(JSON.stringify(fetched.body)).not.toContain(SECRET_TOKEN)

    const tested = await request(app).post('/api/moodle/connection/test')
    expect(tested.status).toBe(200)
    expect(tested.body).toEqual({ ok: true, events: 1 })

    const synced = await request(app).post('/api/moodle/sync')
    expect(synced.status).toBe(200)
    expect(synced.body).toMatchObject({ processed: 1, created: 1 })

    const afterSync = await request(app).get('/api/moodle/status')
    expect(afterSync.body.lastSyncAt).toEqual(expect.any(String))
    expect(afterSync.body.lastSyncEvents).toBe(1)
    expect(afterSync.body.lastSyncSummary).toMatchObject({ created: 1 })

    const disconnected = await request(app).delete('/api/moodle/connection')
    expect(disconnected.status).toBe(204)

    const afterDelete = await request(app).get('/api/moodle/status')
    expect(afterDelete.body).toMatchObject({ configured: false, domain: null })

    // Las tareas importadas siguen ahí después de desconectar.
    const tasks = await request(app).get('/api/tasks')
    expect(tasks.body.some((t: { title: string }) => t.title === 'Entrega proyecto')).toBe(true)

    // Ningún log ni respuesta filtró la URL o el token.
    const allLogs = [...errSpy.mock.calls, ...logSpy.mock.calls].flat().join(' ')
    expect(allLogs).not.toContain(SECRET_TOKEN)
  })

  it('PUT inválido (http o .ics fallido) responde 400, conserva la URL anterior y nunca filtra la URL en logs', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    let fail = false
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
      moodleFetcher: async (url) => {
        if (fail || url.includes('otro')) throw new FeedError('http-status', 403)
        return VALID_ICS
      },
    })

    await request(app).put('/api/moodle/connection').send({ url: MOODLE_URL })

    const badProtocol = await request(app).put('/api/moodle/connection').send({
      url: `http://moodle.ejemplo.edu/cal?authtoken=${SECRET_TOKEN}`,
    })
    expect(badProtocol.status).toBe(400)
    expect(JSON.stringify(badProtocol.body)).not.toContain(SECRET_TOKEN)

    fail = true
    const badFeed = await request(app).put('/api/moodle/connection').send({ url: OTHER_MOODLE_URL })
    expect(badFeed.status).toBe(400)
    expect(JSON.stringify(badFeed.body)).not.toContain(SECRET_TOKEN)

    // La conexión anterior (aulavirtual.ejemplo.edu) se conserva intacta.
    const current = await request(app).get('/api/moodle/status')
    expect(current.body).toMatchObject({ configured: true, domain: 'aulavirtual.ejemplo.edu' })

    const allLogs = errSpy.mock.calls.flat().join(' ')
    expect(allLogs).not.toContain(SECRET_TOKEN)
  })

  it('aislamiento entre cuentas: B no ve ni usa la conexión Moodle de A', async () => {
    const userA = '11111111-1111-4111-8111-111111111111'
    const userB = '22222222-2222-4222-8222-222222222222'
    const repos = createInMemoryRepositories(userA)
    const opts = {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
      moodleFetcher: async () => VALID_ICS,
    }
    const appA = createApp(repos, { ...opts, defaultUserId: userA })
    const appB = createApp(repos, { ...opts, defaultUserId: userB })

    await request(appA).put('/api/moodle/connection').send({ url: MOODLE_URL })

    expect((await request(appB).get('/api/moodle/status')).body).toMatchObject({
      configured: false,
      domain: null,
    })
    expect((await request(appB).post('/api/moodle/sync')).status).toBe(503)

    // B puede conectar su propia URL sin afectar a A.
    await request(appB).put('/api/moodle/connection').send({ url: OTHER_MOODLE_URL })
    expect((await request(appA).get('/api/moodle/status')).body.domain).toBe('aulavirtual.ejemplo.edu')
    expect((await request(appB).get('/api/moodle/status')).body.domain).toBe('otro.ejemplo.edu')
  })
})

describe('Caja negra: CP-004 — el campo de la URL no sirve para visitar destinos internos', () => {
  const setup = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const visited: string[] = []
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
      // El fetcher anota cada URL que el servidor INTENTA descargar.
      moodleFetcher: async (url) => {
        visited.push(url)
        return VALID_ICS
      },
    })
    return { app, visited }
  }

  const INTERNAL_OR_NOT_MOODLE = [
    'https://db/calendar/export_execute.php?userid=1&authtoken=abc',
    'https://backend:3000/api/tasks',
    'https://localhost/calendar/export_execute.php?userid=1&authtoken=abc',
    'https://127.0.0.1/calendar/export_execute.php?userid=1&authtoken=abc',
    'https://169.254.169.254/latest/meta-data/iam/security-credentials/',
    'https://[::1]/calendar/export_execute.php?userid=1&authtoken=abc',
    'https://metadata.google.internal/computeMetadata/v1/',
    'https://aulavirtual.ejemplo.edu:5432/calendar/export_execute.php?userid=1&authtoken=abc',
    'https://aulavirtual.ejemplo.edu/login/index.php',
    'https://ejemplo.com/calendario.ics',
    'file:///etc/passwd',
    'gopher://db:5432/',
  ]

  it.each(INTERNAL_OR_NOT_MOODLE)('PUT %s → 400 sin que el servidor haga ninguna petición', async (url) => {
    const { app, visited } = setup()
    const res = await request(app).put('/api/moodle/connection').send({ url })
    expect(res.status).toBe(400)
    expect(res.body.field).toBe('url')
    expect(visited).toEqual([])
    expect((await request(app).get('/api/moodle/status')).body.configured).toBe(false)
  })

  it.each(INTERNAL_OR_NOT_MOODLE)('POST /connection/test con %s → 400 sin hacer ninguna petición', async (url) => {
    const { app, visited } = setup()
    const res = await request(app).post('/api/moodle/connection/test').send({ url })
    expect(res.status).toBe(400)
    expect(visited).toEqual([])
  })

  it('probar una URL nueva da el MISMO mensaje sea cual sea el fallo (no sirve de sonda)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reasons: FeedError['reason'][] = ['blocked', 'network', 'timeout', 'http-status', 'content-type', 'redirect', 'too-large']
    const messages = new Set<string>()
    for (const reason of reasons) {
      const app = createApp(createInMemoryRepositories(), {
        moodleIcalUrl: '',
        moodleEncryptionKey: ENCRYPTION_KEY,
        moodleFetcher: async () => {
          throw new FeedError(reason)
        },
      })
      const res = await request(app).post('/api/moodle/connection/test').send({ url: MOODLE_URL })
      expect(res.status, reason).toBe(400)
      messages.add(res.body.error)
    }
    // Y una respuesta que no es un calendario también da el mismo mensaje.
    const notIcs = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: '',
      moodleEncryptionKey: ENCRYPTION_KEY,
      moodleFetcher: async () => '<html>login</html>',
    })
    messages.add((await request(notIcs).post('/api/moodle/connection/test').send({ url: MOODLE_URL })).body.error)
    expect(messages.size).toBe(1)
  })

  it('una URL real de Moodle (https, export_execute.php, userid y authtoken) se acepta', async () => {
    const { app, visited } = setup()
    expect((await request(app).post('/api/moodle/connection/test').send({ url: MOODLE_URL })).status).toBe(200)
    expect((await request(app).put('/api/moodle/connection').send({ url: MOODLE_URL })).status).toBe(200)
    expect(visited).toEqual([MOODLE_URL, MOODLE_URL])
  })
})
