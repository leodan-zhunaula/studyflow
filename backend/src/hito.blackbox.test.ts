// =============================================================================
// hito.blackbox.test.ts — Caja NEGRA del cierre del hito: recordatorios, completadas, estadísticas,
// descripción y «Mis cambios» (CP-008, CP-010, CP-011, Q-05). Por HTTP, con memoria y PostgreSQL.
// =============================================================================
import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { Repositories } from './repositories/index.js'
import { createTestBackends, USER_A } from './testing/backends.js'
import type { Task, TaskChange } from './types/index.js'

const FUTURE = '2099-01-10' // lejos de «hoy» para que createdAt <= reminderAt siempre se cumpla
const DEADLINE_GYE = '2099-01-11T04:59:00Z' // 10-ene 23:59 en Guayaquil (UTC−5) = 11-ene 04:59 UTC
const DEADLINE_UTC = '2099-01-10T23:59:00Z' // la misma fecha límite leída en UTC

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`cierre del hito · caja negra (${backend.name})`, () => {
    let repos: Repositories
    let app: ReturnType<typeof createApp>
    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
      app = createApp(repos, { defaultUserId: USER_A })
    })

    const post = (body: object) => request(app).post('/api/tasks').send(body)
    const put = (id: string, body: object) => request(app).put(`/api/tasks/${id}`).send(body)
    const get = (id: string) => request(app).get(`/api/tasks/${id}`)
    const mk = async (body: object) => (await post(body)).body as Task

    // Tarea de Moodle vinculada, con su copia de lo último que mandó Moodle.
    async function moodleTask(over: Partial<Task> = {}): Promise<Task> {
      const now = new Date().toISOString()
      const task: Task = {
        id: randomUUID(), title: 'Entrega Moodle', description: 'Texto de Moodle', subjectId: null, priority: 'medium', dueDate: '2099-02-01', dueTime: '23:59',
        completed: false, source: 'moodle', externalUid: `uid-${randomUUID()}`, confirmedAt: null, reminders: null, reminderAt: null, completedAt: null,
        linkedToMoodle: true, moodleUpdatedAt: now, externalUrl: null, createdAt: now, updatedAt: now, ...over,
      }
      return repos.tasks.create(USER_A, task, { title: task.title, description: task.description, dueDate: task.dueDate, dueTime: task.dueTime, subjectId: task.subjectId })
    }

    // ----------------------------------------------------------------- CP-010: reminders
    describe('CP-010 · reminders', () => {
      it('por defecto null; se guarda y se devuelve; [] = sin recordatorio', async () => {
        expect((await mk({ title: 'a' })).reminders).toBeNull()
        const t = await mk({ title: 'b', reminders: [60, 1440] })
        expect((await get(t.id)).body.reminders).toEqual([60, 1440])
        expect((await put(t.id, { reminders: [] })).body.reminders).toEqual([])
        expect((await put(t.id, { reminders: null })).body.reminders).toBeNull()
      })
      it('el tope es 6 meses (262 800 min): ahí vale, un minuto más no', async () => {
        expect((await post({ title: 'x', reminders: [262800] })).status).toBe(201)
        const res = await post({ title: 'x', reminders: [262801] })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('reminders')
      })
      for (const value of [[0], [-1], [1.5], ['60'], [null], '60', {}, Array.from({ length: 11 }, (_, i) => i + 1)] as unknown[]) {
        it(`rechaza ${JSON.stringify(value)} con field reminders`, async () => {
          const res = await post({ title: 'x', reminders: value })
          expect(res.status).toBe(400)
          expect(res.body.field).toBe('reminders')
        })
      }
    })

    // ----------------------------------------------------------------- CP-010: reminderAt
    describe('CP-010 · reminderAt: createdAt <= reminderAt <= fecha límite, sin desfase de zona', () => {
      it('un instante con zona se guarda y se devuelve en UTC', async () => {
        const t = await mk({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00-05:00' })
        expect(t.reminderAt).toBe('2099-01-10T01:00:00.000Z')
        expect((await get(t.id)).body.reminderAt).toBe('2099-01-10T01:00:00.000Z')
      })
      it('sin zona → 400 con field reminderAt (ambiguo)', async () => {
        const res = await post({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00' })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('reminderAt')
      })
      it('anterior a la creación de la tarea → 400', async () => {
        const res = await post({ title: 'a', dueDate: FUTURE, reminderAt: '2000-01-01T00:00:00Z' })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('reminderAt')
        expect(res.body.error).toMatch(/anterior a la creación/)
      })
      it('el borde de la fecha límite (23:59 en la zona de la cuenta) vale; un minuto después no', async () => {
        expect((await post({ title: 'a', dueDate: FUTURE, reminderAt: DEADLINE_GYE })).status).toBe(201)
        const late = await post({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-11T05:00:00Z' })
        expect(late.status).toBe(400)
        expect(late.body.field).toBe('reminderAt')
        expect(late.body.error).toMatch(/posterior a la fecha límite/)
      })
      it('con hora de entrega el límite es esa hora', async () => {
        expect((await post({ title: 'a', dueDate: FUTURE, dueTime: '08:00', reminderAt: '2099-01-10T13:00:00Z' })).status).toBe(201) // 08:00 GYE
        expect((await post({ title: 'a', dueDate: FUTURE, dueTime: '08:00', reminderAt: '2099-01-10T13:01:00Z' })).status).toBe(400)
      })
      it('la zona de la cuenta decide el límite: cambiarla a UTC mueve la frontera', async () => {
        expect((await post({ title: 'a', dueDate: FUTURE, reminderAt: DEADLINE_GYE })).status).toBe(201)
        expect((await request(app).put('/api/settings').send({ timezone: 'UTC' })).status).toBe(200)
        expect((await post({ title: 'a', dueDate: FUTURE, reminderAt: DEADLINE_GYE })).status).toBe(400) // ahora pasa del límite
        expect((await post({ title: 'a', dueDate: FUTURE, reminderAt: DEADLINE_UTC })).status).toBe(201)
      })
      it('sin fecha límite solo manda createdAt y un tope de 6 meses', async () => {
        const inThreeMonths = new Date(Date.now() + 90 * 86400_000).toISOString()
        const inEightMonths = new Date(Date.now() + 240 * 86400_000).toISOString()
        expect((await post({ title: 'a', reminderAt: inThreeMonths })).status).toBe(201)
        expect((await post({ title: 'a', reminderAt: inEightMonths })).status).toBe(400)
      })
      it('PUT: cambiar o quitar el recordatorio; null lo borra', async () => {
        const t = await mk({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00Z' })
        expect((await put(t.id, { reminderAt: '2099-01-08T20:00:00Z' })).body.reminderAt).toBe('2099-01-08T20:00:00.000Z')
        expect((await put(t.id, { reminderAt: null })).body.reminderAt).toBeNull()
      })
      it('PUT que deja la fecha límite ANTES del recordatorio guardado → 400 y no cambia nada', async () => {
        const t = await mk({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00Z' })
        const res = await put(t.id, { dueDate: '2099-01-05' })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('reminderAt')
        expect((await get(t.id)).body.dueDate).toBe(FUTURE)
      })
      it('PUT que mueve la fecha límite sin romper el recordatorio sí funciona', async () => {
        const t = await mk({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00Z' })
        expect((await put(t.id, { dueDate: '2099-03-01' })).status).toBe(200)
      })
      it('el recordatorio se va con la tarea (borrar)', async () => {
        const t = await mk({ title: 'a', dueDate: FUTURE, reminderAt: '2099-01-09T20:00:00Z' })
        expect((await request(app).delete(`/api/tasks/${t.id}`)).status).toBe(204)
        expect((await get(t.id)).status).toBe(404)
      })
    })

    // ----------------------------------------------------------------- CP-011: completadas y /stats
    describe('CP-011 · completedAt y GET /api/stats', () => {
      const stats = async () => (await request(app).get('/api/stats')).body as { completedTotal: number; open: number }

      it('completar fija completedAt; desmarcar lo limpia; marcar otra vez no lo mueve', async () => {
        const t = await mk({ title: 'a' })
        expect(t.completedAt).toBeNull()
        const done = (await put(t.id, { completed: true })).body as Task
        expect(done.completedAt).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/)
        const again = (await put(t.id, { completed: true })).body as Task
        expect(again.completedAt).toBe(done.completedAt)
        expect(((await put(t.id, { completed: false })).body as Task).completedAt).toBeNull()
      })
      it('toggle completa y desmarca igual que PUT', async () => {
        const t = await mk({ title: 'a' })
        expect(((await request(app).patch(`/api/tasks/${t.id}/toggle`)).body as Task).completedAt).not.toBeNull()
        expect(((await request(app).patch(`/api/tasks/${t.id}/toggle`)).body as Task).completedAt).toBeNull()
      })
      it('/stats: completedTotal sube al completar, baja SOLO al desmarcar, no baja al borrar', async () => {
        const base = await stats()
        const a = await mk({ title: 'a' })
        const b = await mk({ title: 'b' })
        expect(await stats()).toEqual({ completedTotal: base.completedTotal, open: base.open + 2 })
        await put(a.id, { completed: true })
        await put(b.id, { completed: true })
        expect(await stats()).toEqual({ completedTotal: base.completedTotal + 2, open: base.open })
        await put(a.id, { completed: false }) // desmarcar: baja
        expect(await stats()).toEqual({ completedTotal: base.completedTotal + 1, open: base.open + 1 })
        await request(app).delete(`/api/tasks/${b.id}`) // borrar una completada a mano: NO baja
        expect(await stats()).toEqual({ completedTotal: base.completedTotal + 1, open: base.open + 1 })
      })
      it('/stats solo acepta GET sin parámetros', async () => {
        expect((await request(app).get('/api/stats?x=1')).status).toBe(400)
        expect((await request(app).post('/api/stats').send({})).status).toBe(404)
      })
    })

    // ----------------------------------------------------------------- Q-05: descripción
    describe('Q-05 · descripción de hasta 3 000 caracteres', () => {
      it('POST: 3 000 pasa, 3 001 → 400 field description', async () => {
        expect((await post({ title: 'a', description: 'x'.repeat(3000) })).status).toBe(201)
        const res = await post({ title: 'a', description: 'x'.repeat(3001) })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('description')
      })
      it('PUT: cambiar la descripción a más de 3 000 → 400', async () => {
        const t = await mk({ title: 'a', description: 'corta' })
        const res = await put(t.id, { description: 'y'.repeat(3001) })
        expect(res.status).toBe(400)
        expect(res.body.field).toBe('description')
      })
      it('una tarea de Moodle con descripción larga NO falla al editar otro campo ni al reenviar la misma descripción', async () => {
        const long = 'm'.repeat(5000)
        const t = await moodleTask({ description: long })
        expect((await put(t.id, { title: 'Otro título' })).status).toBe(200)
        expect((await put(t.id, { title: 'Otro más', description: long })).status).toBe(200)
        expect(((await get(t.id)).body as Task).description).toBe(long) // nunca se trunca
      })
      it('pero cambiarla a otra larga sí falla, y acortarla pasa', async () => {
        const t = await moodleTask({ description: 'm'.repeat(5000) })
        expect((await put(t.id, { description: 'z'.repeat(4000) })).status).toBe(400)
        expect((await put(t.id, { description: 'corta' })).status).toBe(200)
      })
    })

    // ----------------------------------------------------------------- Hito 5: Mis cambios
    describe('Hito 5 · «Mis cambios»', () => {
      const changes = async (id: string) => (await request(app).get(`/api/tasks/${id}/changes`)).body as TaskChange[]

      it('editar una tarea de Moodle guarda qué cambió (con lo último de Moodle) y marca hasLocalChanges', async () => {
        const t = await moodleTask()
        expect(((await get(t.id)).body as Task & { hasLocalChanges: boolean }).hasLocalChanges).toBe(false)
        await put(t.id, { title: 'Mi título', dueTime: '20:00' })
        const list = await changes(t.id)
        expect(list.map((c) => c.field).sort()).toEqual(['dueTime', 'title'])
        expect(new Set(list.map((c) => c.versionId)).size).toBe(1) // una edición = una versión
        expect(list.find((c) => c.field === 'title')).toMatchObject({ kind: 'mine', moodleValue: 'Entrega Moodle', myValue: 'Mi título' })
        expect(list.find((c) => c.field === 'dueTime')).toMatchObject({ moodleValue: '23:59', myValue: '20:00' })
        expect(((await get(t.id)).body as { hasLocalChanges: boolean }).hasLocalChanges).toBe(true)
        const all = (await request(app).get('/api/tasks')).body as Array<Task & { hasLocalChanges: boolean }>
        expect(all.find((x) => x.id === t.id)?.hasLocalChanges).toBe(true)
      })
      it('reenviar los mismos valores no crea versión', async () => {
        const t = await moodleTask()
        await put(t.id, { title: t.title, description: t.description })
        expect(await changes(t.id)).toEqual([])
      })
      it('las tareas manuales no tienen historial ni hasLocalChanges', async () => {
        const t = await mk({ title: 'manual' })
        await put(t.id, { title: 'editada' })
        expect(await changes(t.id)).toEqual([])
        expect(((await get(t.id)).body as { hasLocalChanges: boolean }).hasLocalChanges).toBe(false)
      })
      it('«Volver a mi versión» restaura TODOS los campos pisados por Moodle y deja el resto; un segundo intento da 409', async () => {
        const t = await moodleTask()
        await put(t.id, { title: 'Mi título', description: 'Mi descripción' })
        // Moodle pisa título y descripción (lo que hace «Aceptar lo de Moodle» en Revisión) y se cambia la fecha por otro lado.
        await repos.tasks.update(USER_A, t.id, { title: 'Título de Moodle 2', description: 'Descripción de Moodle 2', dueDate: '2099-03-03' })
        const res = await request(app).post(`/api/tasks/${t.id}/revert`)
        expect(res.status).toBe(200)
        expect(res.body).toMatchObject({ title: 'Mi título', description: 'Mi descripción', dueDate: '2099-03-03', hasLocalChanges: true })
        expect((await request(app).post(`/api/tasks/${t.id}/revert`)).status).toBe(409)
      })
      it('revert: 409 si no es de Moodle, 404 si no existe', async () => {
        const manual = await mk({ title: 'm' })
        expect((await request(app).post(`/api/tasks/${manual.id}/revert`)).status).toBe(409)
        expect((await request(app).post(`/api/tasks/${randomUUID()}/revert`)).status).toBe(404)
        expect((await request(app).get(`/api/tasks/${randomUUID()}/changes`)).status).toBe(404)
      })
      it('retención: solo las 10 versiones más recientes', async () => {
        const t = await moodleTask()
        for (let i = 1; i <= 12; i++) await put(t.id, { title: `Versión ${i}` })
        const list = await changes(t.id)
        expect(list).toHaveLength(10)
        expect(list[0].myValue).toBe('Versión 12')
        expect(list[9].myValue).toBe('Versión 3')
      })
      it('completar la tarea borra su historial', async () => {
        const t = await moodleTask()
        await put(t.id, { title: 'Editada' })
        expect(await changes(t.id)).toHaveLength(1)
        await put(t.id, { completed: true })
        expect(await changes(t.id)).toEqual([])
        expect(((await get(t.id)).body as { hasLocalChanges: boolean }).hasLocalChanges).toBe(false)
      })
      it('borrar la tarea borra su historial', async () => {
        const t = await moodleTask()
        await put(t.id, { title: 'Editada' })
        await request(app).delete(`/api/tasks/${t.id}`)
        expect(await repos.taskChanges.findByTask(USER_A, t.id)).toEqual([])
      })
      it('al desvincularla (Conservar) el historial se MANTIENE y ya no se registran ediciones nuevas', async () => {
        const t = await moodleTask()
        await put(t.id, { title: 'Editada' })
        await repos.tasks.update(USER_A, t.id, { linkedToMoodle: false })
        expect(await changes(t.id)).toHaveLength(1)
        await put(t.id, { title: 'Editada otra vez' })
        expect(await changes(t.id)).toHaveLength(1)
        expect(((await get(t.id)).body as { hasLocalChanges: boolean }).hasLocalChanges).toBe(true)
      })
    })
  })
}
