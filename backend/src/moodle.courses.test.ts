// =============================================================================
// moodle.courses.test.ts — Materias de Moodle, reglas por curso y aviso «Materias»
// =============================================================================
// Pruebas de INTEGRACIÓN (HTTP → controladores → servicios → repositorios) de:
//   - GET /api/moodle/courses y PUT /api/moodle/courses/:code (D-07).
//   - El aviso `subject` de Revisión (pantalla 25): materia nueva sin nombre o
//     parecida a otra, y sus acciones rename / merge / keepSeparate.
//   - Que fusionar o desasignar NO provoque un aviso falso «Cambió en Moodle».
// Corren con el repositorio en memoria y, si defines TEST_DATABASE_URL, también
// con PostgreSQL (esquema temporal que se borra al terminar).
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { DEFAULT_ACCOUNT_ID } from './config/env.js'
import { createInMemoryRepositories, createPgRepositories, type Repositories } from './repositories/index.js'
import type { ReviewItem, Subject, Task } from './types/index.js'

type App = ReturnType<typeof createApp>

const URL_WITH_TOKEN = 'https://moodle.ejemplo.edu/export?authtoken=SECRETO123'
const TEST_DB_URL = process.env.TEST_DATABASE_URL
const CODE = '03110107_0311714' // un código de curso real de Moodle (sin nombre propio)
const CODE_2 = '03110287_0311999'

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
  { name: 'memoria', enabled: true, fresh: async () => createInMemoryRepositories() },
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
      await pgPool!.query(`INSERT INTO users (id, email, name) VALUES ($1, 'default@studyflow.local', 'Estudiante')`, [
        DEFAULT_ACCOUNT_ID,
      ])
      return createPgRepositories(pgPool!)
    },
  },
]

// Calendario hecho al vuelo. `subject` es lo que Moodle manda en CATEGORIES.
const ics = (events: { uid: number; title: string; date: string; subject: string }[]) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Moodle Pty Ltd//NONSGML Moodle//EN',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.uid}@moodle.ejemplo.edu`,
      `SUMMARY:${e.title}`,
      'DESCRIPTION:',
      'DTSTAMP:20261020T120000Z',
      `DTSTART;VALUE=DATE:${e.date.replaceAll('-', '')}`,
      `CATEGORIES:${e.subject}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n')

const FEED = ics([
  { uid: 1, title: 'Entrega uno', date: '2026-11-10', subject: CODE },
  { uid: 2, title: 'Entrega dos', date: '2026-11-12', subject: CODE },
  { uid: 3, title: 'Lectura tres', date: '2026-11-14', subject: CODE_2 },
])

for (const backend of backends) {
  describe.skipIf(!backend.enabled)(`materias y cursos de Moodle (${backend.name})`, () => {
    let app: App
    let feed: string
    let courseNames: string

    beforeAll(async () => backend.beforeAll?.())
    afterAll(async () => backend.afterAll?.())

    async function start(names = '') {
      courseNames = names
      app = createApp(await backend.fresh(), {
        moodleIcalUrl: URL_WITH_TOKEN,
        moodleFetcher: async () => feed,
        moodleCourseNames: courseNames,
        now: () => new Date('2026-11-01T12:00:00.000Z'),
      })
      // La memoria arranca con 3 materias de ejemplo; PostgreSQL, vacío. Se igualan.
      const existing = ((await request(app).get('/api/subjects')).body as Subject[]).map((s) => s.name)
      for (const name of ['Desarrollo Web', 'Bases de Datos', 'Ingeniería de Software']) {
        if (!existing.includes(name)) await request(app).post('/api/subjects').send({ name })
      }
    }
    beforeEach(async () => {
      feed = FEED
      await start()
    })

    // --- Ayudantes -----------------------------------------------------------
    const sync = async () => {
      const res = await request(app).post('/api/moodle/sync')
      expect(res.status).toBe(200)
      return res.body
    }
    const subjects = async (): Promise<Subject[]> => (await request(app).get('/api/subjects')).body
    const tasks = async (): Promise<Task[]> => (await request(app).get('/api/tasks')).body
    const items = async (type?: string): Promise<ReviewItem[]> =>
      (await request(app).get(type ? `/api/review?type=${type}` : '/api/review')).body
    const resolve = (id: string, body: object) => request(app).post(`/api/review/${id}/resolve`).send(body)
    const courses = async () => (await request(app).get('/api/moodle/courses')).body
    const putCourse = (code: string, body: unknown) => request(app).put(`/api/moodle/courses/${encodeURIComponent(code)}`).send(body as object)
    const byCode = async (code: string) => (await subjects()).find((s) => s.moodleCourseCode === code)

    // --- GET / PUT /moodle/courses -------------------------------------------
    describe('GET y PUT /api/moodle/courses', () => {
      it('GET: sin reglas devuelve una lista vacía', async () => {
        const res = await request(app).get('/api/moodle/courses')
        expect(res.status).toBe(200)
        expect(res.body).toEqual([])
      })

      it('PUT crea la regla y GET la lista con la forma { code, subjectId, policy }', async () => {
        const web = (await subjects())[0]
        const res = await putCourse(CODE, { subjectId: web.id, policy: 'assign' })
        expect(res.status).toBe(200)
        expect(res.body).toEqual({ code: CODE, subjectId: web.id, policy: 'assign' })
        expect(await courses()).toEqual([{ code: CODE, subjectId: web.id, policy: 'assign' }])
      })

      it('PUT sobre el mismo código (aunque cambien las mayúsculas) reemplaza, no duplica', async () => {
        const [web, bd] = await subjects()
        await putCourse('Curso-A', { subjectId: web.id, policy: 'assign' })
        const res = await putCourse('curso-a', { subjectId: bd.id, policy: 'recreate' })
        expect(res.status).toBe(200)
        const all = await courses()
        expect(all).toHaveLength(1)
        expect(all[0]).toMatchObject({ subjectId: bd.id, policy: 'recreate' })
      })

      it('PUT con subjectId null = «Sin materia»', async () => {
        const res = await putCourse(CODE, { subjectId: null, policy: 'assign' })
        expect(res.status).toBe(200)
        expect(res.body).toEqual({ code: CODE, subjectId: null, policy: 'assign' })
      })

      it.each<[string, unknown, string]>([
        ['policy desconocida', { subjectId: null, policy: 'borrar' }, 'policy'],
        ['sin policy', { subjectId: null }, 'policy'],
        ['sin subjectId', { policy: 'assign' }, 'subjectId'],
        ['subjectId de otro tipo', { subjectId: 7, policy: 'assign' }, 'subjectId'],
        ['subjectId que no existe', { subjectId: 'no-existe', policy: 'assign' }, 'subjectId'],
      ])('PUT inválido (%s) → 400 con field', async (_caso, body, field) => {
        const res = await putCourse(CODE, body)
        expect(res.status).toBe(400)
        expect(res.body.field).toBe(field)
        expect(await courses()).toEqual([]) // no guardó nada
      })

      it('PUT con un código demasiado largo, o con saltos de línea → 400', async () => {
        expect((await putCourse('x'.repeat(201), { subjectId: null, policy: 'assign' })).status).toBe(400)
        expect((await putCourse('a\nb', { subjectId: null, policy: 'assign' })).status).toBe(400)
      })

      it('PUT con un cuerpo que no es un objeto → 400', async () => {
        const res = await request(app).put(`/api/moodle/courses/${CODE}`).send('[1]').set('Content-Type', 'application/json')
        expect(res.status).toBe(400)
      })

      it('un parámetro de consulta desconocido → 400 (CP-003)', async () => {
        expect((await request(app).get('/api/moodle/courses?x=1')).status).toBe(400)
        expect((await request(app).put(`/api/moodle/courses/${CODE}?x=1`).send({ subjectId: null, policy: 'assign' })).status).toBe(400)
      })

      it('una materia ajena a esta cuenta no se puede usar (no existe para ella)', async () => {
        // Con memoria no hay segunda cuenta fácil; el id inventado equivale a «de otra cuenta».
        const res = await putCourse(CODE, { subjectId: randomUUID(), policy: 'assign' })
        expect(res.status).toBe(400)
      })
    })

    // --- Materia nueva de Moodle ---------------------------------------------
    describe('materia nueva de Moodle', () => {
      it('un código de curso sin nombre: se crea con el código, queda ligada y levanta un aviso «Materias»', async () => {
        expect(await sync()).toMatchObject({ subjectsCreated: 2, review: { subject: 2 } })
        const subject = (await byCode(CODE))!
        expect(subject).toMatchObject({ name: CODE, moodleCourseCode: CODE })

        const subjectItems = await items('subject')
        expect(subjectItems).toHaveLength(2)
        const item = subjectItems.find((i) => i.subjectId === subject.id)!
        expect(item).toMatchObject({
          type: 'subject',
          taskId: null,
          courseCode: CODE,
          importedTaskCount: 2, // «2 tareas importadas» (pantalla 25)
          similarSubjectId: null,
        })
        const status = (await request(app).get('/api/moodle/status')).body
        expect(status.reviewCounts).toMatchObject({ subject: 2 })
        expect(status.reviewCount).toBe(2)
      })

      it('con nombre en el calendario («Bases de Datos») no hay nada que preguntar', async () => {
        feed = ics([{ uid: 9, title: 'Taller', date: '2026-11-10', subject: 'Bases de Datos' }])
        expect(await sync()).toMatchObject({ subjectsCreated: 0, review: { subject: 0 } }) // ya existía en la semilla (memoria) o se adopta
        expect(await items('subject')).toEqual([])
      })

      it('MOODLE_COURSE_NAMES del .env sigue dando nombre: sin aviso, pero ligada al código', async () => {
        await start(`${CODE}=Redes de computadoras;${CODE_2}=Física`)
        expect(await sync()).toMatchObject({ subjectsCreated: 2, review: { subject: 0 } })
        expect(await byCode(CODE)).toMatchObject({ name: 'Redes de computadoras' })
      })

      it('parecida a una materia que ya tienes: aviso con la materia parecida y el porcentaje', async () => {
        await start(`${CODE}=Redes de computadora;${CODE_2}=Física`) // `start` recrea los repositorios
        const prior = (await request(app).post('/api/subjects').send({ name: 'Redes de computadoras' })).body

        expect(await sync()).toMatchObject({ review: { subject: 1 } }) // «Física» tiene nombre y no se parece a nada
        const [item] = await items('subject')
        expect(item).toMatchObject({ courseCode: CODE, similarSubjectId: prior.id })
        expect(item.similarity).toBeGreaterThanOrEqual(80)
      })

      it('sincronizar otra vez no repite el aviso ni crea otra materia', async () => {
        await sync()
        expect(await sync()).toMatchObject({ subjectsCreated: 0, created: 0, skipped: 3, review: { subject: 0, changed: 0 } })
        expect(await items('subject')).toHaveLength(2)
      })

      it('adopta una materia existente con el mismo nombre: la liga al código sin avisar', async () => {
        await request(app).post('/api/subjects').send({ name: CODE })
        expect(await sync()).toMatchObject({ subjectsCreated: 1 }) // solo CODE_2
        expect(await byCode(CODE)).toBeDefined()
        expect((await subjects()).filter((s) => s.name === CODE)).toHaveLength(1)
      })

      it('el cliente no puede poner moodleCourseCode al crear o editar una materia', async () => {
        const created = await request(app).post('/api/subjects').send({ name: 'Mía', moodleCourseCode: 'hack' })
        expect(created.status).toBe(201)
        expect(created.body.moodleCourseCode).toBeNull()
        const updated = await request(app).put(`/api/subjects/${created.body.id}`).send({ moodleCourseCode: 'hack' })
        expect(updated.body.moodleCourseCode).toBeNull()
      })
    })

    // --- Resolver «Materias» --------------------------------------------------
    describe('resolver un aviso «Materias»', () => {
      const firstItem = async () => {
        await sync()
        const subject = (await byCode(CODE))!
        const item = (await items('subject')).find((i) => i.subjectId === subject.id)!
        return { subject, item }
      }

      it('rename: «Guardar nombre» cambia el nombre, conserva el código y cierra el aviso', async () => {
        const { subject, item } = await firstItem()
        const res = await resolve(item.id, { action: 'rename', name: '  Sistemas operativos ' })
        expect(res.status).toBe(200)
        expect(res.body.task).toBeNull()
        expect(await byCode(CODE)).toMatchObject({ id: subject.id, name: 'Sistemas operativos' })
        expect((await items('subject')).some((i) => i.id === item.id)).toBe(false)
        // La siguiente sincronización la reconoce por el código: no crea otra ni avisa.
        expect(await sync()).toMatchObject({ subjectsCreated: 0, review: { subject: 0, changed: 0 } })
      })

      it('rename: nombre vacío → 400; nombre de otra materia → 409; nada cambia', async () => {
        const { subject, item } = await firstItem()
        expect((await resolve(item.id, { action: 'rename', name: '   ' })).status).toBe(400)
        expect((await resolve(item.id, { action: 'rename' })).status).toBe(400)
        expect((await resolve(item.id, { action: 'rename', name: 'desarrollo web' })).status).toBe(409)
        expect(await byCode(CODE)).toMatchObject({ id: subject.id, name: CODE })
        expect((await items('subject')).some((i) => i.id === item.id)).toBe(true) // sigue abierto
      })

      it('merge: mueve las tareas, borra la materia y guarda la regla; las próximas sincronizaciones no la recrean ni avisan', async () => {
        const { subject, item } = await firstItem()
        const target = (await subjects()).find((s) => s.name === 'Desarrollo Web')!

        const res = await resolve(item.id, { action: 'merge', intoSubjectId: target.id })
        expect(res.status).toBe(200)
        expect((await subjects()).some((s) => s.id === subject.id)).toBe(false)
        const moved = (await tasks()).filter((t) => t.title.startsWith('Entrega'))
        expect(moved).toHaveLength(2)
        expect(moved.every((t) => t.subjectId === target.id)).toBe(true)
        expect(await courses()).toEqual([{ code: CODE, subjectId: target.id, policy: 'assign' }])

        // Lo importante: el calendario NO cambió, así que no hay avisos falsos de «Cambió en Moodle»
        // (la copia de Moodle de cada tarea también pasó a la materia destino).
        expect(await sync()).toMatchObject({ created: 0, updated: 0, subjectsCreated: 0, review: { changed: 0, subject: 0 } })
        expect((await subjects()).some((s) => s.moodleCourseCode === CODE)).toBe(false)
      })

      it('merge: una tarea nueva de ese curso llega directamente a la materia destino', async () => {
        const { item } = await firstItem()
        const target = (await subjects()).find((s) => s.name === 'Desarrollo Web')!
        await resolve(item.id, { action: 'merge', intoSubjectId: target.id })

        feed = ics([{ uid: 4, title: 'Entrega nueva', date: '2026-11-16', subject: CODE }])
        expect(await sync()).toMatchObject({ created: 1, subjectsCreated: 0 })
        expect((await tasks()).find((t) => t.title === 'Entrega nueva')?.subjectId).toBe(target.id)
      })

      it.each<[string, object, number]>([
        ['sin intoSubjectId', { action: 'merge' }, 400],
        ['destino inexistente', { action: 'merge', intoSubjectId: 'no-existe' }, 400],
        ['acción de otro tipo', { action: 'keep' }, 400],
      ])('merge inválido (%s) → %i y no cambia nada', async (_caso, body, status) => {
        const { subject, item } = await firstItem()
        expect((await resolve(item.id, body)).status).toBe(status)
        expect(await byCode(CODE)).toMatchObject({ id: subject.id })
        expect(await courses()).toEqual([])
      })

      it('merge consigo misma → 400', async () => {
        const { subject, item } = await firstItem()
        expect((await resolve(item.id, { action: 'merge', intoSubjectId: subject.id })).status).toBe(400)
      })

      it('keepSeparate: queda como está y no se vuelve a avisar', async () => {
        const { subject, item } = await firstItem()
        expect((await resolve(item.id, { action: 'keepSeparate' })).status).toBe(200)
        expect(await byCode(CODE)).toMatchObject({ id: subject.id, name: CODE })
        expect(await sync()).toMatchObject({ review: { subject: 0 } })
        expect((await resolve(item.id, { action: 'keepSeparate' })).status).toBe(409)
      })

      it('borrar la materia desde la app también cierra su aviso', async () => {
        const { subject, item } = await firstItem()
        expect((await request(app).delete(`/api/subjects/${subject.id}?tasks=unassign`)).status).toBe(204)
        expect((await items('subject')).some((i) => i.id === item.id)).toBe(false)
        expect((await resolve(item.id, { action: 'keepSeparate' })).status).toBe(404)
      })
    })

    // --- Reglas por curso en la sincronización --------------------------------
    describe('reglas por curso al sincronizar', () => {
      it('assign + «Sin materia»: las tareas de ese curso llegan sin materia y no se crea ninguna', async () => {
        await putCourse(CODE, { subjectId: null, policy: 'assign' })
        expect(await sync()).toMatchObject({ created: 3, subjectsCreated: 1 /* solo CODE_2 */ })
        const mine = (await tasks()).filter((t) => t.title.startsWith('Entrega'))
        expect(mine.every((t) => t.subjectId === null)).toBe(true)
        expect(await byCode(CODE)).toBeUndefined()
      })

      it('assign → una materia: las tareas del curso van a ella', async () => {
        const web = (await subjects())[0]
        await putCourse(CODE, { subjectId: web.id, policy: 'assign' })
        await sync()
        expect((await tasks()).filter((t) => t.title.startsWith('Entrega')).every((t) => t.subjectId === web.id)).toBe(true)
      })

      it('recreate: la materia se vuelve a crear al importar, con su aviso', async () => {
        await putCourse(CODE, { subjectId: null, policy: 'recreate' })
        expect(await sync()).toMatchObject({ subjectsCreated: 2, review: { subject: 2 } })
        expect(await byCode(CODE)).toBeDefined()
      })

      it('flujo de la ventana 27: borrar una materia de Moodle («dejar sin materia») y pedir «asignar» no la recrea', async () => {
        await sync()
        const subject = (await byCode(CODE))!
        expect((await request(app).delete(`/api/subjects/${subject.id}?tasks=unassign`)).status).toBe(204)
        await putCourse(CODE, { subjectId: null, policy: 'assign' })

        expect(await sync()).toMatchObject({ created: 0, subjectsCreated: 0, review: { changed: 0, subject: 0 } })
        expect(await byCode(CODE)).toBeUndefined()
        expect((await tasks()).filter((t) => t.title.startsWith('Entrega')).every((t) => t.subjectId === null)).toBe(true)
      })

      it('borrar la materia a la que apunta una regla deja la regla en «Sin materia»', async () => {
        const created = (await request(app).post('/api/subjects').send({ name: 'Temporal' })).body
        await putCourse(CODE, { subjectId: created.id, policy: 'assign' })
        expect((await request(app).delete(`/api/subjects/${created.id}`)).status).toBe(204)
        expect(await courses()).toEqual([{ code: CODE, subjectId: null, policy: 'assign' }])
      })
    })
  })
}
