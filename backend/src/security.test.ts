// =============================================================================
// security.test.ts — Pruebas de SEGURIDAD de la API (CORS, entradas, aislamiento)
// =============================================================================
// Se ejecutan por HTTP (supertest) contra la app completa. Cubren:
//   1. CORS: solo el origen del frontend; nada de comodín; preflight acotado.
//   2. Entradas hostiles: inyección SQL, XSS guardado, cuerpos enormes, JSON roto,
//      tipos equivocados, parámetros de consulta raros.
//   3. Asignación masiva (mass assignment): el cliente no puede fijar campos
//      internos (cuenta, origen, UID, vínculo con Moodle, código de curso).
//   4. Secretos: ni la URL de Moodle ni su token salen en ninguna respuesta.
//   5. Aislamiento entre cuentas: una cuenta recibe 404 en TODO lo ajeno,
//      incluidos los avisos de Revisión y las reglas por curso (hito 4).
// Las de aislamiento corren también con PostgreSQL si defines TEST_DATABASE_URL.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { ENV } from './config/env.js'
import { createInMemoryRepositories, createPgRepositories, type Repositories } from './repositories/index.js'
import type { ReviewItem, Subject, Task } from './types/index.js'

const FRONTEND = ENV.FRONTEND_URL
const EVIL = 'https://evil.example'
const SECRET = 'SECRETO-TOKEN-123'
const URL_WITH_TOKEN = `https://moodle.ejemplo.edu/calendar/export_execute.php?userid=7&authtoken=${SECRET}`
const USER_A = '00000000-0000-4000-8000-0000000000a1'
const USER_B = '00000000-0000-4000-8000-0000000000b2'
const TEST_DB_URL = process.env.TEST_DATABASE_URL

// ---------------------------------------------------------------------------
// 1. CORS
// ---------------------------------------------------------------------------
describe('CORS', () => {
  const app = createApp()

  it('al origen del frontend le responde con ESE origen, nunca con el comodín *', async () => {
    const res = await request(app).get('/api/health').set('Origin', FRONTEND)
    expect(res.headers['access-control-allow-origin']).toBe(FRONTEND)
    expect(res.headers['access-control-allow-origin']).not.toBe('*')
  })

  it('a un origen ajeno NUNCA le devuelve su propio origen (el navegador bloquea la lectura)', async () => {
    const res = await request(app).get('/api/tasks').set('Origin', EVIL)
    expect(res.headers['access-control-allow-origin']).not.toBe(EVIL)
    expect(res.headers['access-control-allow-origin']).not.toBe('*')
  })

  it.each(['null', 'http://localhost:5173.evil.example', 'http://evil.example/http://localhost:5173', FRONTEND.replace('http:', 'https:')])(
    'un origen «parecido» (%s) tampoco se refleja',
    async (origin) => {
      const res = await request(app).get('/api/health').set('Origin', origin)
      expect(res.headers['access-control-allow-origin']).not.toBe(origin)
    },
  )

  it('el preflight de un origen ajeno no autoriza nada a ese origen', async () => {
    const res = await request(app)
      .options('/api/tasks/abc')
      .set('Origin', EVIL)
      .set('Access-Control-Request-Method', 'DELETE')
      .set('Access-Control-Request-Headers', 'content-type')
    expect(res.headers['access-control-allow-origin']).not.toBe(EVIL)
  })

  it('el preflight del frontend solo anuncia los métodos y cabeceras previstos', async () => {
    const res = await request(app)
      .options('/api/tasks')
      .set('Origin', FRONTEND)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type')
    expect(res.status).toBe(204)
    expect(res.headers['access-control-allow-origin']).toBe(FRONTEND)
    expect(res.headers['access-control-allow-methods'].split(',').sort()).toEqual(['DELETE', 'GET', 'PATCH', 'POST', 'PUT'])
    expect(res.headers['access-control-allow-headers'].toLowerCase()).toBe('content-type,authorization')
  })

  it('no autoriza credenciales entre orígenes (la cookie de sesión será del mismo origen)', async () => {
    const res = await request(app).get('/api/health').set('Origin', FRONTEND)
    expect(res.headers['access-control-allow-credentials']).toBeUndefined()
  })

  it('declara Vary: Origin para que una caché no mezcle respuestas de orígenes distintos', async () => {
    const res = await request(app).get('/api/health').set('Origin', FRONTEND)
    expect(String(res.headers.vary ?? '').toLowerCase()).toContain('origin')
  })

  it('CORS no es autenticación: un cliente sin navegador (curl) igual puede llamar, por eso la autorización es del servidor', async () => {
    // Documenta un límite: CORS solo protege a los navegadores. El aislamiento por
    // cuenta (sección 5) y la futura sesión (hito 7) son las defensas reales.
    const res = await request(app).get('/api/tasks').set('Origin', EVIL)
    expect(res.status).toBe(200)
  })
})

// ---------------------------------------------------------------------------
// 2. Entradas hostiles
// ---------------------------------------------------------------------------
describe('entradas hostiles', () => {
  const app = createApp()

  const SQLI = ["'; DROP TABLE tasks; --", "' OR '1'='1", '1; SELECT pg_sleep(5)', '" OR ""="', '\\\'; DELETE FROM subjects; --']

  it.each(SQLI)('inyección SQL en títulos y nombres (%s) se guarda como texto y no rompe nada', async (payload) => {
    const subject = await request(app).post('/api/subjects').send({ name: `Mat ${payload}` })
    expect(subject.status).toBe(201)
    const task = await request(app).post('/api/tasks').send({ title: payload, description: payload, subjectId: subject.body.id })
    expect(task.status).toBe(201)
    expect(task.body.title).toBe(payload.trim())
    // Las tablas siguen intactas.
    expect((await request(app).get('/api/tasks')).status).toBe(200)
    expect((await request(app).get(`/api/tasks/${task.body.id}`)).body.title).toBe(payload.trim())
  })

  it.each(SQLI)('inyección SQL en parámetros de consulta (%s) → 400, sin filtrar datos', async (payload) => {
    for (const path of ['/api/tasks?subjectId=', '/api/tasks?completed=', '/api/tasks?priority=', '/api/review?type=']) {
      const res = await request(app).get(path + encodeURIComponent(payload))
      expect(res.status, path).toBe(400)
    }
  })

  it.each(SQLI)('inyección SQL en ids de ruta (%s) → 404, no 500', async (payload) => {
    for (const path of ['/api/tasks/', '/api/subjects/', '/api/moodle/courses/']) {
      const res = await request(app).get(path + encodeURIComponent(payload))
      expect([404, 400, 405]).toContain(res.status)
      expect(res.status).not.toBe(500)
    }
    const put = await request(app).put(`/api/moodle/courses/${encodeURIComponent(payload)}`).send({ subjectId: null, policy: 'assign' })
    expect(put.status).toBe(200) // el código es solo texto: se guarda tal cual y no se interpreta
    expect((await request(app).get('/api/moodle/courses')).body.some((c: { code: string }) => c.code === payload.trim())).toBe(true)
  })

  it('XSS guardado: el texto con HTML vuelve idéntico, como JSON (nunca como HTML)', async () => {
    const xss = '<img src=x onerror=alert(1)><script>alert(2)</script>'
    const created = await request(app).post('/api/tasks').send({ title: xss, description: xss })
    expect(created.status).toBe(201)
    const read = await request(app).get(`/api/tasks/${created.body.id}`)
    expect(read.headers['content-type']).toMatch(/application\/json/)
    expect(read.body.title).toBe(xss) // escapar al pintar es cosa del frontend (React lo hace)
  })

  it('un cuerpo enorme (> 100 kB) se rechaza con 413 y sin detalles internos', async () => {
    const res = await request(app).post('/api/tasks').send({ title: 'x', description: 'y'.repeat(200_000) })
    expect(res.status).toBe(413)
    expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules|at .*\(/i)
  })

  it('JSON roto, vacío o de otro tipo → 400/415 y sin traza de pila', async () => {
    for (const [type, body] of [
      ['application/json', '{"title":'],
      ['application/json', 'null'],
      ['application/json', '[1,2]'],
      ['application/json', '"texto"'],
    ] as const) {
      const res = await request(app).post('/api/tasks').set('Content-Type', type).send(body)
      expect(res.status, body).toBe(400)
      expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules/i)
    }
    // Sin cuerpo JSON: título obligatorio → 400, nunca 500.
    expect((await request(app).post('/api/tasks').set('Content-Type', 'text/plain').send('title=hola')).status).toBe(400)
  })

  it.each<[string, unknown]>([
    ['número', 42],
    ['objeto', { $ne: null }],
    ['arreglo', ['a']],
    ['booleano', true],
  ])('tipos equivocados (%s como título) → 400, nunca 500', async (_t, value) => {
    expect((await request(app).post('/api/tasks').send({ title: value })).status).toBe(400)
    expect((await request(app).post('/api/subjects').send({ name: value })).status).toBe(400)
  })

  it('un 404 y un 400 devuelven solo { error } (sin traza, sin SQL, sin rutas del servidor)', async () => {
    for (const res of [await request(app).get('/api/nada'), await request(app).get('/api/tasks/no-existe'), await request(app).post('/api/tasks').send({})]) {
      expect(typeof res.body.error).toBe('string')
      expect(JSON.stringify(res.body)).not.toMatch(/stack|node_modules|SELECT |INSERT |pg_|C:\\/i)
    }
  })

  it('las cabeceras no revelan la tecnología del servidor (X-Powered-By)', async () => {
    const res = await request(app).get('/api/health')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })

  it('las respuestas JSON llevan X-Content-Type-Options: nosniff', async () => {
    const res = await request(app).get('/api/health')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })

  it('métodos no previstos (TRACE, PROPFIND) no ejecutan nada', async () => {
    expect([404, 405, 501]).toContain((await request(app).trace('/api/tasks')).status)
  })
})

// ---------------------------------------------------------------------------
// 3. Asignación masiva
// ---------------------------------------------------------------------------
describe('asignación masiva (campos internos que el cliente no puede fijar)', () => {
  const app = createApp()

  it('POST /tasks ignora id, userId, source, externalUid, archivedAt, linkedToMoodle y demás campos internos', async () => {
    const res = await request(app).post('/api/tasks').send({
      title: 'Normal',
      id: 'fijo-por-el-cliente',
      userId: USER_B,
      source: 'moodle',
      externalUid: 'uid-falso',
      archivedAt: '2026-01-01T00:00:00.000Z', // campo retirado (CP-006): se ignora como cualquier desconocido
      confirmedAt: '2026-01-01T00:00:00.000Z',
      linkedToMoodle: true,
      moodleUpdatedAt: '2026-01-01T00:00:00.000Z',
      externalUrl: 'https://evil.example',
      completed: true,
      createdAt: '1999-01-01T00:00:00.000Z',
    })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      source: 'manual',
      externalUid: null,
      confirmedAt: null,
      linkedToMoodle: false,
      moodleUpdatedAt: null,
      externalUrl: null,
      completed: false,
    })
    expect(res.body.id).not.toBe('fijo-por-el-cliente')
    expect(res.body.createdAt).not.toBe('1999-01-01T00:00:00.000Z')
    expect(res.body).not.toHaveProperty('userId')
  })

  it('PUT /tasks no puede cambiar origen, UID, vínculo ni el archivo', async () => {
    const task = (await request(app).post('/api/tasks').send({ title: 'T' })).body
    const res = await request(app).put(`/api/tasks/${task.id}`).send({
      source: 'moodle',
      externalUid: 'uid-falso',
      linkedToMoodle: true,
      archivedAt: '2026-01-01T00:00:00.000Z',
      id: 'otro',
      userId: USER_B,
      title: 'Editada',
    })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ id: task.id, title: 'Editada', source: 'manual', externalUid: null, linkedToMoodle: false, confirmedAt: null })
  })

  it('POST y PUT /subjects no aceptan moodleCourseCode ni id del cliente', async () => {
    const created = await request(app).post('/api/subjects').send({ name: 'Mía', id: 'fijo', moodleCourseCode: 'hack' })
    expect(created.status).toBe(201)
    expect(created.body.moodleCourseCode).toBeNull()
    expect(created.body.id).not.toBe('fijo')
    const updated = await request(app).put(`/api/subjects/${created.body.id}`).send({ moodleCourseCode: 'hack', id: 'otro' })
    expect(updated.body).toMatchObject({ id: created.body.id, moodleCourseCode: null })
  })

  it('un aviso de Revisión no se crea ni se modifica por HTTP (solo la sincronización lo hace)', async () => {
    expect((await request(app).post('/api/review').send({ type: 'missing', taskId: 'x' })).status).toBe(404)
    expect((await request(app).put('/api/review/abc').send({})).status).toBe(404)
    expect((await request(app).delete('/api/review/abc')).status).toBe(404)
  })
})

// ---------------------------------------------------------------------------
// 4. Secretos
// ---------------------------------------------------------------------------
describe('secretos: la URL de Moodle y su token no salen nunca', () => {
  it('ninguna respuesta (estado, errores, sincronización, avisos) contiene el token', async () => {
    const feed = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:1@m',
      'SUMMARY:Tarea',
      'DTSTAMP:20261020T120000Z',
      'DTSTART;VALUE=DATE:20261110',
      'CATEGORIES:03110107_0311714',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const app = createApp(createInMemoryRepositories(), {
      moodleIcalUrl: URL_WITH_TOKEN,
      moodleFetcher: async () => feed,
    })
    const bodies: string[] = []
    const seen = async (p: Promise<{ text: string; headers: unknown }>) => {
      const res = await p
      bodies.push(res.text, JSON.stringify(res.headers))
    }
    await seen(request(app).get('/api/moodle/status'))
    await seen(request(app).post('/api/moodle/sync'))
    await seen(request(app).get('/api/review'))
    await seen(request(app).get('/api/tasks'))
    await seen(request(app).get('/api/subjects'))
    await seen(request(app).get('/api/moodle/courses'))
    await seen(request(app).get('/api/moodle/connection')) // no existe
    await seen(request(app).put('/api/moodle/connection').send({ url: URL_WITH_TOKEN }))
    await seen(request(app).post('/api/moodle/connection/test').send({ url: `${URL_WITH_TOKEN}&x=1` }))
    expect(bodies.join('\n')).not.toContain(SECRET)
  })
})

// ---------------------------------------------------------------------------
// 5. Aislamiento entre cuentas
// ---------------------------------------------------------------------------
interface Backend {
  name: string
  enabled: boolean
  beforeAll?: () => Promise<void>
  afterAll?: () => Promise<void>
  fresh: () => Promise<Repositories>
}
let pgAdmin: Pool | undefined
let pgPool: Pool | undefined
const pgSchema = `test_${randomUUID().replaceAll('-', '').slice(0, 12)}`

const backends: Backend[] = [
  { name: 'memoria', enabled: true, fresh: async () => createInMemoryRepositories(USER_A) },
  {
    name: 'PostgreSQL',
    enabled: Boolean(TEST_DB_URL),
    beforeAll: async () => {
      pgAdmin = new Pool({ connectionString: TEST_DB_URL })
      await pgAdmin.query(`CREATE SCHEMA ${pgSchema}`)
      pgPool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${pgSchema}` })
      await pgPool.query(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'))
    },
    afterAll: async () => {
      await pgPool?.end()
      await pgAdmin?.query(`DROP SCHEMA IF EXISTS ${pgSchema} CASCADE`)
      await pgAdmin?.end()
    },
    fresh: async () => {
      await pgPool!.query('TRUNCATE users, settings, tasks, subjects, dismissed_external_uids CASCADE')
      await pgPool!.query(
        `INSERT INTO users (id, email, name) VALUES ($1, 'a@studyflow.local', 'A'), ($2, 'b@studyflow.local', 'B')`,
        [USER_A, USER_B],
      )
      return createPgRepositories(pgPool!)
    },
  },
]

const feedFor = (n: number) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    ...[1, 2].flatMap((i) => [
      'BEGIN:VEVENT',
      `UID:${n}-${i}@moodle.ejemplo.edu`,
      `SUMMARY:Entrega ${i}`,
      'DTSTAMP:20261020T120000Z',
      `DTSTART;VALUE=DATE:2026111${i}`,
      'CATEGORIES:03110107_0311714',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n')

for (const backend of backends) {
  describe.skipIf(!backend.enabled)(`aislamiento entre cuentas (${backend.name})`, () => {
    let appA: ReturnType<typeof createApp>
    let appB: ReturnType<typeof createApp>

    beforeAll(async () => backend.beforeAll?.())
    afterAll(async () => backend.afterAll?.())

    beforeEach(async () => {
      const repos = await backend.fresh()
      const options = { now: () => new Date('2026-11-01T12:00:00.000Z') }
      appA = createApp(repos, { ...options, defaultUserId: USER_A, moodleIcalUrl: URL_WITH_TOKEN, moodleFetcher: async () => feedFor(1) })
      appB = createApp(repos, { ...options, defaultUserId: USER_B, moodleIcalUrl: URL_WITH_TOKEN, moodleFetcher: async () => feedFor(2) })
    })

    it('cada cuenta sincroniza lo suyo y no ve lo de la otra (tareas, materias, avisos, reglas)', async () => {
      await request(appA).post('/api/moodle/sync')
      await request(appB).post('/api/moodle/sync')

      const tasksA = (await request(appA).get('/api/tasks')).body as Task[]
      const tasksB = (await request(appB).get('/api/tasks')).body as Task[]
      // (la memoria trae 2 tareas de ejemplo: solo se cuentan las importadas)
      const imported = (tasks: Task[]) => tasks.filter((t) => t.source === 'moodle')
      expect(imported(tasksA).map((t) => t.externalUid).sort()).toEqual(['1-1@moodle.ejemplo.edu', '1-2@moodle.ejemplo.edu'])
      expect(imported(tasksB).map((t) => t.externalUid).sort()).toEqual(['2-1@moodle.ejemplo.edu', '2-2@moodle.ejemplo.edu'])

      const itemsA = (await request(appA).get('/api/review')).body as ReviewItem[]
      const itemsB = (await request(appB).get('/api/review')).body as ReviewItem[]
      expect(itemsA).toHaveLength(1) // su materia sin nombre
      expect(itemsB).toHaveLength(1)
      expect(itemsA[0].id).not.toBe(itemsB[0].id)

      // Un mismo código de curso puede existir en las dos cuentas, cada una con su materia.
      const subjA = ((await request(appA).get('/api/subjects')).body as Subject[]).find((s) => s.moodleCourseCode)!
      const subjB = ((await request(appB).get('/api/subjects')).body as Subject[]).find((s) => s.moodleCourseCode)!
      expect(subjA.moodleCourseCode).toBe(subjB.moodleCourseCode)
      expect(subjA.id).not.toBe(subjB.id)
    })

    it('lo ajeno responde 404 (nunca 403) en tareas, materias y avisos; y no se modifica', async () => {
      await request(appA).post('/api/moodle/sync')
      const task = ((await request(appA).get('/api/tasks')).body as Task[])[0]
      const subject = ((await request(appA).get('/api/subjects')).body as Subject[])[0]
      const item = ((await request(appA).get('/api/review')).body as ReviewItem[])[0]

      expect((await request(appB).get(`/api/tasks/${task.id}`)).status).toBe(404)
      expect((await request(appB).put(`/api/tasks/${task.id}`).send({ title: 'robada' })).status).toBe(404)
      expect((await request(appB).patch(`/api/tasks/${task.id}/toggle`)).status).toBe(404)
      expect((await request(appB).delete(`/api/tasks/${task.id}`)).status).toBe(404)
      expect((await request(appB).get(`/api/subjects/${subject.id}`)).status).toBe(404)
      expect((await request(appB).put(`/api/subjects/${subject.id}`).send({ name: 'robada' })).status).toBe(404)
      expect((await request(appB).delete(`/api/subjects/${subject.id}?tasks=unassign`)).status).toBe(404)
      expect((await request(appB).post(`/api/review/${item.id}/resolve`).send({ action: 'keepSeparate' })).status).toBe(404)

      // Nada cambió para su dueña.
      expect((await request(appA).get(`/api/tasks/${task.id}`)).body).toMatchObject({ title: task.title, completed: false })
      expect(((await request(appA).get('/api/review')).body as ReviewItem[]).map((i) => i.id)).toContain(item.id)
    })

    it('no se puede usar una materia ajena: al crear una tarea, al fusionar ni en una regla de curso (400)', async () => {
      const foreign = (await request(appA).post('/api/subjects').send({ name: 'De A' })).body
      const own = (await request(appB).post('/api/subjects').send({ name: 'De B' })).body

      expect((await request(appB).post('/api/tasks').send({ title: 'x', subjectId: foreign.id })).status).toBe(400)
      expect((await request(appB).put('/api/moodle/courses/curso').send({ subjectId: foreign.id, policy: 'assign' })).status).toBe(400)
      expect((await request(appB).delete(`/api/subjects/${own.id}?tasks=merge&into=${foreign.id}`)).status).toBe(400)
      // Y la regla de A no es visible para B.
      await request(appA).put('/api/moodle/courses/curso').send({ subjectId: foreign.id, policy: 'assign' })
      expect((await request(appB).get('/api/moodle/courses')).body).toEqual([])
    })

    it('fusionar un aviso de Materias con una materia ajena → 400 y no mueve nada', async () => {
      await request(appA).post('/api/moodle/sync')
      await request(appB).post('/api/moodle/sync')
      const itemA = ((await request(appA).get('/api/review?type=subject')).body as ReviewItem[])[0]
      const subjB = ((await request(appB).get('/api/subjects')).body as Subject[]).find((s) => s.moodleCourseCode)!

      const res = await request(appA).post(`/api/review/${itemA.id}/resolve`).send({ action: 'merge', intoSubjectId: subjB.id })
      expect(res.status).toBe(400)
      expect(((await request(appA).get('/api/tasks')).body as Task[]).every((t) => t.subjectId !== subjB.id)).toBe(true)
      expect(((await request(appB).get('/api/tasks')).body as Task[]).every((t) => t.subjectId === subjB.id)).toBe(true)
    })

    it('los ajustes y la conexión con Moodle son por cuenta', async () => {
      await request(appA).put('/api/settings').send({ timezone: 'America/Bogota' })
      expect((await request(appB).get('/api/settings')).body.timezone).toBe('America/Guayaquil')
      expect((await request(appA).get('/api/moodle/status')).body.reviewCount).toBe(0)
    })
  })
}
