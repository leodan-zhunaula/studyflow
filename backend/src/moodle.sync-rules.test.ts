// =============================================================================
// moodle.sync-rules.test.ts — Reglas de la sincronización, de punta a punta
// =============================================================================
// Pruebas de INTEGRACIÓN: pasan por HTTP (supertest) → controladores →
// servicios → repositorios, con los calendarios de fixtures/sync (ver su
// README). Cada regla tiene su prueba.
//
// Las mismas pruebas corren DOS veces: con el repositorio en memoria y con
// PostgreSQL (solo si defines TEST_DATABASE_URL, igual que
// pg.repositories.test.ts). Así comprobamos que los dos se comportan igual.
//
// El reloj está FIJADO (`clock`): las fechas de los avisos y el borrado
// automático no dependen de cuándo se ejecuten las pruebas.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './app.js'
import { DEFAULT_ACCOUNT_ID } from './config/env.js'
import { createInMemoryRepositories, createPgRepositories, type Repositories } from './repositories/index.js'
import { FeedError } from './services/ics.downloader.js'
import type { ReviewItem, Task } from './types/index.js'

type App = ReturnType<typeof createApp>
type Fixture = '1-inicial' | '2-siguiente' | '3-reaparece' | 'vacio'

const fixture = (name: Fixture) => readFileSync(new URL(`../fixtures/sync/${name}.ics`, import.meta.url), 'utf-8')
const uid = (n: number) => `${n}@moodle.ejemplo.edu`
const URL_WITH_TOKEN = 'https://moodle.ejemplo.edu/export?authtoken=SECRETO123'
const T0 = new Date('2026-11-01T12:00:00.000Z')
const TEST_DB_URL = process.env.TEST_DATABASE_URL

// Cómo conseguir repositorios vacíos de cada tipo.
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
    // Esquema temporal, como en pg.repositories.test.ts: tus datos no se tocan.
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
        `INSERT INTO users (id, email, name) VALUES ($1, 'default@studyflow.local', 'Estudiante')`,
        [DEFAULT_ACCOUNT_ID],
      )
      return createPgRepositories(pgPool!)
    },
  },
]

for (const backend of backends) {
  describe.skipIf(!backend.enabled)(`reglas de sincronización con Moodle (${backend.name})`, () => {
    let app: App
    let feed: string | Error
    let clock: Date

    beforeAll(async () => backend.beforeAll?.())
    afterAll(async () => backend.afterAll?.())

    beforeEach(async () => {
      clock = T0
      feed = fixture('1-inicial')
      app = createApp(await backend.fresh(), {
        moodleIcalUrl: URL_WITH_TOKEN,
        moodleFetcher: async () => {
          if (feed instanceof Error) throw feed
          return feed
        },
        now: () => clock,
      })
    })

    // --- Ayudantes -----------------------------------------------------------
    async function sync(name: Fixture) {
      feed = fixture(name)
      return syncFeed()
    }
    async function syncFeed() {
      const res = await request(app).post('/api/moodle/sync')
      expect(res.status).toBe(200)
      return res.body
    }
    // Calendario hecho al vuelo (para casos que los archivos de fixtures no cubren).
    const ics = (events: { uid: number; title: string; date: string; subject?: string; description?: string }[]) =>
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Moodle Pty Ltd//NONSGML Moodle//EN',
        ...events.flatMap((e) => [
          'BEGIN:VEVENT',
          `UID:${uid(e.uid)}`,
          `SUMMARY:${e.title}`,
          `DESCRIPTION:${e.description ?? ''}`,
          'DTSTAMP:20261020T120000Z',
          `DTSTART;VALUE=DATE:${e.date.replaceAll('-', '')}`,
          `CATEGORIES:${e.subject ?? 'Bases de Datos'}`,
          'END:VEVENT',
        ]),
        'END:VCALENDAR',
      ].join('\r\n')
    const visible = async (): Promise<Task[]> => (await request(app).get('/api/tasks')).body
    const visibleByUid = async (n: number) => (await visible()).find((t) => t.externalUid === uid(n))
    const reviewItems = async (type?: string): Promise<ReviewItem[]> =>
      (await request(app).get(type ? `/api/review?type=${type}` : '/api/review')).body
    const resolveItem = (id: string, body: object) => request(app).post(`/api/review/${id}/resolve`).send(body)
    const moodleStatus = async () => (await request(app).get('/api/moodle/status')).body
    const subjectName = async (id: string) =>
      ((await request(app).get('/api/subjects')).body as { id: string; name: string }[]).find((s) => s.id === id)?.name
    const edit = (id: string, body: object) => request(app).put(`/api/tasks/${id}`).send(body)

    // --- Nueva / idempotencia ------------------------------------------------
    it('nueva: la primera sincronización crea una tarea por evento, vinculada a Moodle', async () => {
      expect(await sync('1-inicial')).toMatchObject({ processed: 5, created: 5, updated: 0, archived: 0 })
      const imported = (await visible()).filter((t) => t.source === 'moodle')
      expect(imported.map((t) => t.externalUid).sort()).toEqual([2000, 2001, 2002, 2003, 2004].map(uid))
      expect(imported.every((t) => t.archivedAt === null && t.priority === 'medium')).toBe(true)
      expect(imported.every((t) => t.linkedToMoodle && t.moodleUpdatedAt === T0.toISOString())).toBe(true)
      expect(await reviewItems()).toEqual([]) // lo normal no genera avisos
    })

    it('nueva: un evento que aparece en la siguiente sincronización se crea', async () => {
      await sync('1-inicial')
      expect(await sync('2-siguiente')).toMatchObject({ created: 1 })
      expect(await visibleByUid(2006)).toMatchObject({ title: 'Proyecto final', dueDate: '2026-11-25' })
    })

    it('sincronizar dos veces el mismo calendario no duplica ni modifica nada', async () => {
      await sync('1-inicial')
      const before = await visible()
      expect(await sync('1-inicial')).toEqual({
        processed: 5,
        created: 0,
        updated: 0,
        skipped: 5,
        dismissed: 0,
        archived: 0,
        restored: 0,
        incomplete: 0,
        subjectsCreated: 0,
        review: { missing: 0, duplicate: 0, changed: 0, subject: 0, returned: 0 },
        duplicatesDiscarded: 0,
      })
      expect(await visible()).toEqual(before) // también updatedAt
    })

    // --- Cambió en Moodle ----------------------------------------------------
    it('cambió y NO la tocaste: Moodle manda y se aplica sin avisar', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      clock = new Date(T0.getTime() + 60_000)

      expect(await sync('2-siguiente')).toMatchObject({ updated: 1, review: { changed: 0 } })
      const after = (await visibleByUid(2001))!
      expect(after).toMatchObject({
        id: task.id,
        title: 'Entrega 1: modelo E-R (ampliada)',
        description: 'Sube el PDF. Nuevo plazo.',
        dueDate: '2026-11-07',
        moodleUpdatedAt: clock.toISOString(),
      })
      expect(await subjectName(after.subjectId!)).toBe('Ingeniería de Software')
      expect(await reviewItems('changed')).toEqual([])
    })

    it('cambió y la habías editado: NO se pisa; va a «Cambió en Moodle» con tu versión y la de Moodle', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await edit(task.id, { title: 'Mi título', description: 'Mis notas', dueDate: '2030-01-01', priority: 'high' })

      expect(await sync('2-siguiente')).toMatchObject({ updated: 0, review: { changed: 1 } })
      expect(await visibleByUid(2001)).toMatchObject({ title: 'Mi título', description: 'Mis notas', dueDate: '2030-01-01' })

      const [item] = await reviewItems('changed')
      expect(item).toMatchObject({ type: 'changed', taskId: task.id, otherTaskId: null })
      expect(item.changes).toEqual(
        expect.arrayContaining([
          { field: 'title', before: 'Mi título', after: 'Entrega 1: modelo E-R (ampliada)' },
          { field: 'dueDate', before: '2030-01-01', after: '2026-11-07' },
        ]),
      )
      expect((await moodleStatus()).reviewCounts).toMatchObject({ changed: 1 })
      expect((await moodleStatus()).reviewCount).toBe(2) // este cambio + el «ya no está» de 2002 (2-siguiente ya no lo trae)

      // Sincronizar otra vez con el mismo calendario NO repite el aviso.
      expect(await sync('2-siguiente')).toMatchObject({ review: { changed: 0 } })
      expect(await reviewItems('changed')).toHaveLength(1)
    })

    it('«Aceptar lo de Moodle» aplica los cambios y cierra el aviso', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await edit(task.id, { title: 'Mi título', priority: 'high' })
      await sync('2-siguiente')
      const [item] = await reviewItems('changed')

      const res = await resolveItem(item.id, { action: 'acceptMoodle' })
      expect(res.status).toBe(200)
      expect(res.body.resolved.id).toBe(item.id)
      expect(res.body.task).toMatchObject({ title: 'Entrega 1: modelo E-R (ampliada)', dueDate: '2026-11-07', priority: 'high' })
      expect(await reviewItems('changed')).toEqual([])
      expect((await resolveItem(item.id, { action: 'acceptMoodle' })).status).toBe(409) // ya resuelto
    })

    it('«Volver a mi versión» conserva lo tuyo y no vuelve a avisar hasta que Moodle cambie otra vez', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await edit(task.id, { title: 'Mi título' })
      await sync('2-siguiente')
      const [item] = await reviewItems('changed')

      const res = await resolveItem(item.id, { action: 'keepMine' })
      expect(res.status).toBe(200)
      expect(res.body.task).toMatchObject({ title: 'Mi título' })

      // Mismo calendario: sin aviso nuevo.
      expect(await sync('2-siguiente')).toMatchObject({ review: { changed: 0 } })
      expect(await reviewItems('changed')).toEqual([])

      // Moodle cambia de NUEVO la misma tarea: ahora sí avisa.
      feed = ics([{ uid: 2001, title: 'Entrega 1 (otra vez)', date: '2026-11-08', subject: 'Ingeniería de Software' }])
      expect(await syncFeed()).toMatchObject({ review: { changed: 1 } })
    })

    it('completada: sigue completada aunque Moodle cambie su fecha, y se avisa', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await request(app).patch(`/api/tasks/${task.id}/toggle`)

      expect(await sync('2-siguiente')).toMatchObject({ review: { changed: 1 } })
      expect(await visibleByUid(2001)).toMatchObject({ id: task.id, completed: true, dueDate: '2026-11-05' })
      const [item] = await reviewItems('changed')
      expect(item.changes).toEqual(expect.arrayContaining([{ field: 'dueDate', before: '2026-11-05', after: '2026-11-07' }]))
    })

    it('completada sin cambios en Moodle: no se recrea, no avisa y sigue completada', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2003))!
      await request(app).patch(`/api/tasks/${task.id}/toggle`)

      expect(await sync('2-siguiente')).toMatchObject({ review: { changed: 0 } })
      const copies = (await visible()).filter((t) => t.externalUid === uid(2003))
      expect(copies).toHaveLength(1)
      expect(copies[0]).toMatchObject({ id: task.id, completed: true })
    })

    // --- Borrada (lápida) ----------------------------------------------------
    it('borrada: una tarea importada que borras a mano no se vuelve a crear', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2004))!
      expect((await request(app).delete(`/api/tasks/${task.id}`)).status).toBe(204)

      expect(await sync('2-siguiente')).toMatchObject({ dismissed: 1, created: 1 }) // 1 = 2006, no 2004
      expect(await sync('3-reaparece')).toMatchObject({ dismissed: 1, created: 0 })
      expect(await visibleByUid(2004)).toBeUndefined()
    })

    it('borrar una tarea manual no deja lápida ni afecta a la sincronización', async () => {
      const subject = (await request(app).post('/api/subjects').send({ name: 'Manual' })).body
      const manual = (await request(app).post('/api/tasks').send({ title: 'Mía', subjectId: subject.id })).body
      expect((await request(app).delete(`/api/tasks/${manual.id}`)).status).toBe(204)
      expect(await sync('1-inicial')).toMatchObject({ created: 5, dismissed: 0 })
    })

    // --- Ya no está en Moodle ------------------------------------------------
    it('desaparecida: va a «Ya no está en Moodle» y sale de la lista; fuera de la ventana no', async () => {
      await sync('1-inicial')
      clock = new Date(T0.getTime() + 60_000)
      expect(await sync('2-siguiente')).toMatchObject({ archived: 0, review: { missing: 1 } })

      // 2002 (10 nov) está en la ventana 7–25 nov: pendiente de revisar y fuera de la lista.
      expect(await visibleByUid(2002)).toBeUndefined()
      const [item] = await reviewItems('missing')
      expect(item).toMatchObject({ type: 'missing', createdAt: clock.toISOString(), autoDeleteAt: null })
      expect(await moodleStatus()).toMatchObject({ reviewCount: 1, reviewCounts: { missing: 1 } })
      // 2000 (1 nov) queda fuera de la ventana: sigue visible y sin aviso.
      expect(await visibleByUid(2000)).toMatchObject({ linkedToMoodle: true })

      // Sincronizar otra vez no repite el aviso.
      expect(await sync('2-siguiente')).toMatchObject({ review: { missing: 0 } })
      expect(await reviewItems('missing')).toHaveLength(1)
    })

    it('reaparece antes de decidir: el aviso se cierra solo y la tarea vuelve a la lista', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      expect(await visibleByUid(2002)).toBeUndefined()

      expect(await sync('3-reaparece')).toMatchObject({ created: 0, review: { missing: 0 } })
      expect(await visibleByUid(2002)).toMatchObject({ linkedToMoodle: true })
      expect(await reviewItems()).toEqual([])
    })

    it('las tareas manuales nunca van a «Ya no está», aunque su fecha caiga en la ventana', async () => {
      const subject = (await request(app).post('/api/subjects').send({ name: 'Manual' })).body
      const manual = (await request(app).post('/api/tasks').send({ title: 'Mía', subjectId: subject.id, dueDate: '2026-11-10' }))
        .body
      await sync('1-inicial')
      await sync('2-siguiente')
      expect((await visible()).find((t) => t.id === manual.id)).toBeDefined()
      expect((await reviewItems('missing')).every((i) => i.taskId !== manual.id)).toBe(true)
    })

    it('«Descartar» borra la tarea y deja lápida: no vuelve aunque reaparezca', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const [item] = await reviewItems('missing')

      const res = await resolveItem(item.id, { action: 'discard' })
      expect(res.status).toBe(200)
      expect(res.body.task).toBeNull()
      expect((await request(app).get(`/api/tasks/${item.taskId}`)).status).toBe(404)
      expect(await sync('3-reaparece')).toMatchObject({ dismissed: 1, created: 0 })
      expect(await visibleByUid(2002)).toBeUndefined()
    })

    it('«Conservar»: queda como tarea normal sin vínculo y guarda su UID; si reaparece, «Volvió a Moodle»', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const [item] = await reviewItems('missing')

      const kept = await resolveItem(item.id, { action: 'keep' })
      expect(kept.status).toBe(200)
      expect(kept.body.task).toMatchObject({ linkedToMoodle: false, externalUid: uid(2002), source: 'moodle' })
      expect(await visibleByUid(2002)).toBeDefined() // vuelve a la lista

      // En otra sincronización reaparece: no se duplica, llega a Revisión.
      clock = new Date(T0.getTime() + 3600_000)
      expect(await sync('3-reaparece')).toMatchObject({ created: 0, review: { returned: 1 } })
      expect((await visible()).filter((t) => t.externalUid === uid(2002))).toHaveLength(1)
      const [returned] = await reviewItems('returned')
      expect(returned).toMatchObject({ type: 'returned', taskId: kept.body.task.id, keptAt: T0.toISOString() })
      // «Volvió a Moodle» cuenta dentro de «Ya no está en Moodle» (pantalla 39).
      expect((await moodleStatus()).reviewCounts).toMatchObject({ missing: 1 })

      // Sin avisos repetidos.
      expect(await sync('3-reaparece')).toMatchObject({ review: { returned: 0 } })
      expect(await reviewItems('returned')).toHaveLength(1)

      // «Vincular con Moodle»: vuelve a ser la tarea de Moodle.
      const relinked = await resolveItem(returned.id, { action: 'relink' })
      expect(relinked.status).toBe(200)
      expect(relinked.body.task).toMatchObject({ linkedToMoodle: true, title: 'Foro 2: presenta tu proyecto' })
      expect(await reviewItems()).toEqual([])
    })

    it('«Volvió a Moodle» → «Mantener separada»: no se vuelve a avisar', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const [missing] = await reviewItems('missing')
      await resolveItem(missing.id, { action: 'keep' })
      await sync('3-reaparece')
      const [returned] = await reviewItems('returned')

      expect((await resolveItem(returned.id, { action: 'keepSeparate' })).status).toBe(200)
      expect(await sync('3-reaparece')).toMatchObject({ review: { returned: 0 } })
      expect(await reviewItems()).toEqual([])
      expect(await visibleByUid(2002)).toMatchObject({ linkedToMoodle: false })
    })

    // --- Posible duplicado ---------------------------------------------------
    it('huella exacta: un evento nuevo igual a una tarea tuya se descarta sin avisar', async () => {
      await sync('1-inicial')
      const taller = (await visibleByUid(2004))!
      // Otro UID, mismo título (sin tilde ni «:»), misma materia y misma fecha.
      feed = ics([{ uid: 3000, title: 'TALLER 4 indices', date: '2026-11-20' }])
      expect(taller.title).toBe('Taller 4: índices')

      expect(await syncFeed()).toMatchObject({ created: 0, duplicatesDiscarded: 1, review: { duplicate: 0 } })
      expect(await visibleByUid(3000)).toBeUndefined()
      // Este calendario de un solo día también deja a 2004 «sin venir», pero no hay avisos de duplicado.
      expect(await reviewItems('duplicate')).toEqual([])
    })

    it('parecida ≥ 80 %: se crea y va a «Posible duplicado»; «Mantener ambas» la deja', async () => {
      await sync('1-inicial')
      const subjectId = (await visibleByUid(2001))!.subjectId
      const mine = (
        await request(app)
          .post('/api/tasks')
          .send({ title: 'Entrega del informe de laboratorio', subjectId, dueDate: '2026-12-01' })
      ).body
      feed = ics([{ uid: 3001, title: 'Entrega del informe de laboratorios', date: '2026-12-02' }])

      expect(await syncFeed()).toMatchObject({ created: 1, review: { duplicate: 1 } })
      const [item] = await reviewItems('duplicate')
      const created = (await visibleByUid(3001))!
      expect(item).toMatchObject({ type: 'duplicate', taskId: created.id, otherTaskId: mine.id })
      expect(item.similarity).toBeGreaterThanOrEqual(80)
      expect((await moodleStatus()).reviewCounts).toMatchObject({ duplicate: 1 })

      expect((await resolveItem(item.id, { action: 'keepBoth' })).status).toBe(200)
      expect(await visibleByUid(3001)).toBeDefined()
      expect((await visible()).find((t) => t.id === mine.id)).toBeDefined()
      expect(await reviewItems()).toEqual([])
    })

    it('«Quedarme con la mía» borra la de Moodle y deja lápida; keepTaskId inválido → 400', async () => {
      await sync('1-inicial')
      const subjectId = (await visibleByUid(2001))!.subjectId
      const mine = (
        await request(app).post('/api/tasks').send({ title: 'Entrega del informe de laboratorio', subjectId, dueDate: '2026-12-01' })
      ).body
      feed = ics([{ uid: 3001, title: 'Entrega del informe de laboratorios', date: '2026-12-02' }])
      await syncFeed()
      const [item] = await reviewItems('duplicate')

      expect((await resolveItem(item.id, { action: 'keepOne' })).status).toBe(400) // falta keepTaskId
      expect((await resolveItem(item.id, { action: 'keepOne', keepTaskId: 'otra' })).status).toBe(400)
      expect(await reviewItems('duplicate')).toHaveLength(1) // sigue abierto

      const res = await resolveItem(item.id, { action: 'keepOne', keepTaskId: mine.id })
      expect(res.status).toBe(200)
      expect(res.body.task).toMatchObject({ id: mine.id })
      expect(await visibleByUid(3001)).toBeUndefined()
      expect(await syncFeed()).toMatchObject({ created: 0, dismissed: 1 }) // no vuelve
    })

    it('guarda de números: «Tarea 1» y «Tarea 2» no son duplicado', async () => {
      await sync('1-inicial')
      const subjectId = (await visibleByUid(2001))!.subjectId
      await request(app).post('/api/tasks').send({ title: 'Tarea 1', subjectId, dueDate: '2026-12-01' })
      feed = ics([{ uid: 3002, title: 'Tarea 2', date: '2026-12-01' }])
      expect(await syncFeed()).toMatchObject({ created: 1, duplicatesDiscarded: 0, review: { duplicate: 0 } })
    })

    // --- Resolver: errores ---------------------------------------------------
    it('resolver: 404 si no existe, 400 si la acción no corresponde al tipo', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const [item] = await reviewItems('missing')
      expect((await resolveItem(randomUUID(), { action: 'keep' })).status).toBe(404)
      expect((await resolveItem('no-es-un-uuid', { action: 'keep' })).status).toBe(404)
      expect((await resolveItem(item.id, { action: 'keepBoth' })).status).toBe(400)
      expect((await resolveItem(item.id, {})).status).toBe(400)
      expect((await request(app).get('/api/review?type=raro')).status).toBe(400)
      expect((await request(app).get('/api/review?foo=1')).status).toBe(400)
      expect(await reviewItems('missing')).toHaveLength(1) // nada cambió
    })

    // --- Borrado automático --------------------------------------------------
    it('borrado automático: a los N días (N ≥ 3) se borra y deja lápida; antes, no', async () => {
      await sync('1-inicial')
      await sync('2-siguiente') // 2002 pasa a Revisión en T0
      expect((await request(app).put('/api/settings').send({ missingTaskMode: 'autoDelete', autoDeleteDays: 3 })).status).toBe(200)

      const [item] = await reviewItems('missing')
      expect(item.autoDeleteAt).toBe(new Date(T0.getTime() + 3 * 24 * 3600_000).toISOString())

      clock = new Date(T0.getTime() + 3 * 24 * 3600_000 - 1)
      expect(await reviewItems('missing')).toHaveLength(1)

      clock = new Date(T0.getTime() + 3 * 24 * 3600_000)
      expect(await reviewItems('missing')).toEqual([])
      expect((await request(app).get(`/api/tasks/${item.taskId}`)).status).toBe(404)
      expect(await sync('3-reaparece')).toMatchObject({ dismissed: 1, created: 0 })
    })

    it('modo «mantener»: nunca se borra sola, pase el tiempo que pase', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      clock = new Date(T0.getTime() + 365 * 24 * 3600_000)
      expect(await reviewItems('missing')).toHaveLength(1)
    })

    it('los duplicados y los cambios nunca se borran solos', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await edit(task.id, { title: 'Mi título' })
      await sync('2-siguiente')
      await request(app).put('/api/settings').send({ missingTaskMode: 'autoDelete', autoDeleteDays: 3 })
      clock = new Date(T0.getTime() + 30 * 24 * 3600_000)
      expect(await reviewItems('changed')).toHaveLength(1)
      expect((await reviewItems('changed'))[0].autoDeleteAt).toBeNull()
    })

    // --- Protección ----------------------------------------------------------
    it('calendario vacío: no se levanta ningún aviso', async () => {
      await sync('1-inicial')
      expect(await sync('vacio')).toMatchObject({ processed: 0, review: { missing: 0 } })
      expect(await reviewItems()).toEqual([])
      expect((await visible()).filter((t) => t.source === 'moodle')).toHaveLength(5)
    })

    it('descarga fallida: error y no se levanta ni se borra nada', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await sync('1-inicial')
      feed = new FeedError('timeout')
      expect((await request(app).post('/api/moodle/sync')).status).toBe(504)
      expect(await reviewItems()).toEqual([])
      expect((await visible()).filter((t) => t.source === 'moodle')).toHaveLength(5)
      vi.restoreAllMocks()
    })

    it('borrar una tarea con aviso abierto cierra también el aviso', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await edit(task.id, { title: 'Mi título' })
      await sync('2-siguiente')
      expect(await reviewItems('changed')).toHaveLength(1)

      await request(app).delete(`/api/tasks/${task.id}`)
      expect(await reviewItems('changed')).toEqual([])
    })
  })
}
