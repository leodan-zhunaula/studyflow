// =============================================================================
// moodle.legacy.test.ts — Tareas importadas ANTES de la v0.4 (sin copia de Moodle)
// =============================================================================
// Las tareas que ya estaban en la BD cuando se aplicó la migración 005 no tienen
// «copia de lo último que mandó Moodle», así que no se sabe qué editó el
// estudiante. Regla: si la tarea se modificó alguna vez, Moodle AVISA en vez de
// pisarla (nunca se pierde una edición); si nunca se modificó, se actualiza.
// -----------------------------------------------------------------------------
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { Repositories } from './repositories/index.js'
import { createTestBackends, USER_A } from './testing/backends.js'
import type { ReviewItem, Task } from './types/index.js'

const feedWith = (title: string, date = '20261110') =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:legacy-1@moodle.ejemplo.edu',
    `SUMMARY:${title}`,
    'DESCRIPTION:',
    'DTSTAMP:20261020T120000Z',
    `DTSTART;VALUE=DATE:${date}`,
    'CATEGORIES:Bases de Datos',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`tareas importadas antes de la v0.4 (${backend.name})`, () => {
    let repos: Repositories
    let app: ReturnType<typeof createApp>
    let feed: string
    let subjectId: string

    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
      feed = feedWith('Título de Moodle')
      app = createApp(repos, {
        defaultUserId: USER_A,
        moodleIcalUrl: 'https://moodle.ejemplo.edu/x',
        moodleFetcher: async () => feed,
        now: () => new Date('2026-11-01T12:00:00.000Z'),
      })
      const existing = (await repos.subjects.findAll(USER_A)).find((s) => s.name === 'Bases de Datos')
      subjectId =
        existing?.id ??
        (await repos.subjects.create(USER_A, { id: crypto.randomUUID(), name: 'Bases de Datos', color: 'blue', moodleCourseCode: null })).id
    })

    // Una tarea «antigua»: de Moodle, vinculada y SIN copia (create sin el tercer argumento).
    const legacy = async (over: Partial<Task> = {}) => {
      const created = '2026-10-01T10:00:00.000Z'
      return repos.tasks.create(USER_A, {
        id: crypto.randomUUID(),
        title: 'Título viejo',
        description: '',
        subjectId,
        priority: 'medium',
        dueDate: '2026-11-10',
        dueTime: null,
        completed: false,
        source: 'moodle',
        externalUid: 'legacy-1@moodle.ejemplo.edu',
        confirmedAt: null,
        reminders: null,
        reminderAt: null,
        completedAt: null,
        linkedToMoodle: true,
        moodleUpdatedAt: null,
        externalUrl: null,
        createdAt: created,
        updatedAt: created,
        ...over,
      })
    }
    const find = async () => ((await request(app).get('/api/tasks')).body as Task[]).find((t) => t.externalUid === 'legacy-1@moodle.ejemplo.edu')!
    const changed = async () => (await request(app).get('/api/review?type=changed')).body as ReviewItem[]

    it('nunca modificada: Moodle la actualiza en silencio y desde entonces ya hay copia', async () => {
      await legacy()
      const res = await request(app).post('/api/moodle/sync')
      expect(res.body).toMatchObject({ updated: 1, review: { changed: 0 } })
      expect(await find()).toMatchObject({ title: 'Título de Moodle' })
      expect((await repos.tasks.findMoodleSnapshots(USER_A)).size).toBe(1)
    })

    it('modificada alguna vez (updatedAt > createdAt): NO se pisa, Moodle avisa con las dos versiones', async () => {
      await legacy({ title: 'Mi edición', updatedAt: '2026-10-15T10:00:00.000Z' })
      const res = await request(app).post('/api/moodle/sync')
      expect(res.body).toMatchObject({ updated: 0, review: { changed: 1 } })
      expect(await find()).toMatchObject({ title: 'Mi edición' }) // tu edición sigue
      const [item] = await changed()
      expect(item.changes).toEqual([{ field: 'title', before: 'Mi edición', after: 'Título de Moodle' }])
    })

    it('modificada pero igual a lo de Moodle: no hay nada que avisar', async () => {
      await legacy({ title: 'Título de Moodle', updatedAt: '2026-10-15T10:00:00.000Z' })
      expect(await (await request(app).post('/api/moodle/sync')).body).toMatchObject({ review: { changed: 0 } })
      expect(await changed()).toEqual([])
    })

    it('completada: sigue completada y avisa si Moodle cambia algo', async () => {
      await legacy({ completed: true })
      expect((await request(app).post('/api/moodle/sync')).body).toMatchObject({ review: { changed: 1 } })
      expect(await find()).toMatchObject({ completed: true, title: 'Título viejo' })
    })

    it('tras la primera sincronización ya no es «antigua»: el aviso se resuelve y no se repite', async () => {
      await legacy({ title: 'Mi edición', updatedAt: '2026-10-15T10:00:00.000Z' })
      await request(app).post('/api/moodle/sync')
      const [item] = await changed()
      await request(app).post(`/api/review/${item.id}/resolve`).send({ action: 'keepMine' })
      expect((await request(app).post('/api/moodle/sync')).body).toMatchObject({ review: { changed: 0 } })
      expect(await changed()).toEqual([])
      expect(await find()).toMatchObject({ title: 'Mi edición' })
    })
  })
}
