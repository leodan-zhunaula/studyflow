// =============================================================================
// validation.persistence.test.ts — Zod + CP-009 + persistencia, con memoria y PostgreSQL
// =============================================================================
// Comprueba por HTTP que lo que se VALIDA y lo que se IGNORA llega (o no llega) a la base de datos:
//   - un cuerpo inválido no escribe nada;
//   - los campos desconocidos se descartan, se avisan y NO se guardan;
//   - `settings.reminderDelivery` (objeto anidado) se guarda limpio y se recupera igual;
//   - los datos siguen ahí al «reiniciar» la API (una app nueva sobre los mismos repositorios);
//   - bordes de texto (250 caracteres, Unicode, comillas) y concurrencia.
// Con TEST_DATABASE_URL (npm test lo busca solo) corre también contra PostgreSQL real.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { Repositories } from './repositories/index.js'
import { createTestBackends, USER_A } from './testing/backends.js'
import type { Subject, Task } from './types/index.js'

const H = 'x-ignored-fields'

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`validación y persistencia (${backend.name})`, () => {
    let repos: Repositories
    let app: ReturnType<typeof createApp>
    const boot = () => createApp(repos, { defaultUserId: USER_A, now: () => new Date('2026-11-01T12:00:00.000Z') })

    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
      app = boot()
    })

    const mine = async (a = app) =>
      ((await request(a).get('/api/tasks')).body as Task[]).filter((t) => !['task-1', 'task-2'].includes(t.id) && !t.id.startsWith('aaaaaaa'))

    // ---------------------------------------------------------------------
    describe('un cuerpo inválido no escribe nada', () => {
      it.each([
        [{ title: 123 }],
        [{ title: 'ok', priority: 'urgent' }],
        [{ title: 'ok', dueDate: '2026-02-31' }],
        [{ title: 'ok', dueTime: '10:00' }], // hora sin fecha
        [{ title: 'ok', completed: 'sí' }],
        [{ title: 'ok', subjectId: 5 }],
      ])('POST /tasks %j → 400 y la base queda igual', async (body) => {
        const before = (await mine()).length
        const res = await request(app).post('/api/tasks').send(body)
        expect(res.status).toBe(400)
        expect((await mine()).length).toBe(before)
      })

      it('PUT /tasks con un valor inválido → 400 y la tarea no cambia', async () => {
        const created = (await request(app).post('/api/tasks').send({ title: 'Original', dueDate: '2026-11-20' })).body as Task
        const res = await request(app).put(`/api/tasks/${created.id}`).send({ title: 'Nuevo', dueDate: 'mañana' })
        expect(res.status).toBe(400)
        const after = (await request(app).get(`/api/tasks/${created.id}`)).body as Task
        expect(after.title).toBe('Original')
        expect(after.dueDate).toBe('2026-11-20')
      })

      it('PUT /settings inválido → 400 y los ajustes no cambian', async () => {
        const before = (await request(app).get('/api/settings')).body
        for (const bad of [{ timezone: 'Marte/Olimpo' }, { autoDeleteDays: 2 }, { reminderOffsets: [] }, { reminderDelivery: { mode: 'window', from: '10:00', to: '09:00' } }]) {
          expect((await request(app).put('/api/settings').send(bad)).status).toBe(400)
        }
        expect((await request(app).get('/api/settings')).body).toEqual(before)
      })
    })

    // ---------------------------------------------------------------------
    describe('campos desconocidos: se avisan y NO se guardan (CP-009)', () => {
      it('POST /tasks: 201, cabecera con los ignorados y la tarea sin ellos', async () => {
        const res = await request(app).post('/api/tasks').send({ title: 'Con errata', dueDat: '2026-12-20', isAdmin: true, userId: 'otra-cuenta' })
        expect(res.status).toBe(201)
        expect(res.headers[H]).toBe('dueDat, isAdmin, userId')
        const stored = (await request(app).get(`/api/tasks/${res.body.id}`)).body as Task
        expect(stored.title).toBe('Con errata')
        expect(stored.dueDate).toBeNull()
        expect(JSON.stringify(stored)).not.toContain('isAdmin')
      })

      it('PUT /subjects: se actualiza lo conocido y se avisa del resto', async () => {
        const created = (await request(app).post('/api/subjects').send({ name: 'Persistencia 1' })).body as Subject
        const res = await request(app).put(`/api/subjects/${created.id}`).send({ name: 'Persistencia 2', colour: 'red' })
        expect(res.status).toBe(200)
        expect(res.headers[H]).toBe('colour')
        expect(((await request(app).get('/api/subjects')).body as Subject[]).some((s) => s.name === 'Persistencia 2')).toBe(true)
      })
    })

    // ---------------------------------------------------------------------
    describe('settings.reminderDelivery: objeto anidado', () => {
      it('fixedTime con un campo de más: se guarda limpio, se avisa y se recupera igual', async () => {
        const res = await request(app).put('/api/settings').send({ reminderDelivery: { mode: 'fixedTime', time: '09:00', extra: 'x' } })
        expect(res.status).toBe(200)
        expect(res.headers[H]).toBe('reminderDelivery.extra')
        const got = (await request(app).get('/api/settings')).body
        expect(got.reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
        // Y sobrevive a «reiniciar» la API.
        expect(((await request(boot()).get('/api/settings')).body).reminderDelivery).toEqual({ mode: 'fixedTime', time: '09:00' })
      })

      it('cambiar de fixedTime a window y volver no deja restos del modo anterior', async () => {
        await request(app).put('/api/settings').send({ reminderDelivery: { mode: 'window', from: '08:00', to: '20:00', x: 1 } })
        expect((await request(app).get('/api/settings')).body.reminderDelivery).toEqual({ mode: 'window', from: '08:00', to: '20:00' })
        await request(app).put('/api/settings').send({ reminderDelivery: { mode: 'fixedTime', time: '07:30' } })
        expect((await request(app).get('/api/settings')).body.reminderDelivery).toEqual({ mode: 'fixedTime', time: '07:30' })
      })

      it('una actualización parcial no borra el resto de ajustes', async () => {
        await request(app).put('/api/settings').send({ university: 'UTM', syncOnOpen: false, reminderOffsets: [60, 1440] })
        await request(app).put('/api/settings').send({ reminderDelivery: { mode: 'fixedTime', time: '10:15' } })
        const got = (await request(app).get('/api/settings')).body
        expect(got.university).toBe('UTM')
        expect(got.syncOnOpen).toBe(false)
        expect(got.reminderOffsets).toEqual([60, 1440])
        expect(got.reminderDelivery).toEqual({ mode: 'fixedTime', time: '10:15' })
      })
    })

    // ---------------------------------------------------------------------
    describe('persistencia tras «reiniciar» la API', () => {
      it('tareas, materias y su vínculo siguen ahí con una app nueva sobre los mismos datos', async () => {
        const subject = (await request(app).post('/api/subjects').send({ name: 'Persistente' })).body as Subject
        const task = (await request(app).post('/api/tasks').send({ title: 'Sobrevive', subjectId: subject.id, dueDate: '2026-12-01', dueTime: '08:30', priority: 'high' })).body as Task
        const restarted = boot()
        const again = (await request(restarted).get(`/api/tasks/${task.id}`)).body as Task
        expect(again).toMatchObject({ title: 'Sobrevive', subjectId: subject.id, dueDate: '2026-12-01', dueTime: '08:30', priority: 'high', completed: false })
        expect(((await request(restarted).get('/api/subjects')).body as Subject[]).map((s) => s.id)).toContain(subject.id)
      })

      it('completar y borrar persisten', async () => {
        const a = (await request(app).post('/api/tasks').send({ title: 'A completar' })).body as Task
        const b = (await request(app).post('/api/tasks').send({ title: 'A borrar' })).body as Task
        await request(app).patch(`/api/tasks/${a.id}/toggle`)
        await request(app).delete(`/api/tasks/${b.id}`)
        const restarted = boot()
        expect(((await request(restarted).get(`/api/tasks/${a.id}`)).body as Task).completed).toBe(true)
        expect((await request(restarted).get(`/api/tasks/${b.id}`)).status).toBe(404)
      })
    })

    // ---------------------------------------------------------------------
    describe('bordes de texto y concurrencia', () => {
      it('un título de exactamente 250 caracteres se guarda completo; 251 se rechaza', async () => {
        const ok = await request(app).post('/api/tasks').send({ title: 'x'.repeat(250) })
        expect(ok.status).toBe(201)
        expect(((await request(app).get(`/api/tasks/${ok.body.id}`)).body as Task).title).toHaveLength(250)
        expect((await request(app).post('/api/tasks').send({ title: 'x'.repeat(251) })).status).toBe(400)
      })

      it('Unicode, comillas y SQL en el texto se guardan tal cual (consultas parametrizadas)', async () => {
        const title = `Ñandú «ü» 日本語 😀 '; DROP TABLE tasks; --`
        const created = await request(app).post('/api/tasks').send({ title, description: `línea 1\nlínea 2 "citada"` })
        expect(created.status).toBe(201)
        const stored = (await request(app).get(`/api/tasks/${created.body.id}`)).body as Task
        expect(stored.title).toBe(title)
        expect(stored.description).toBe(`línea 1\nlínea 2 "citada"`)
        expect((await request(app).get('/api/tasks')).status).toBe(200) // la tabla sigue existiendo
      })

      it('20 creaciones simultáneas: todas llegan, sin duplicados ni pérdidas', async () => {
        const results = await Promise.all(Array.from({ length: 20 }, (_, i) => request(app).post('/api/tasks').send({ title: `Paralela ${i}` })))
        expect(results.every((r) => r.status === 201)).toBe(true)
        const titles = (await mine()).map((t) => t.title).filter((t) => t.startsWith('Paralela'))
        expect(new Set(titles).size).toBe(20)
        expect(titles).toHaveLength(20)
      })

      it('borrar una materia con tareas sin decir qué hacer con ellas → 409 y nada se pierde', async () => {
        const subject = (await request(app).post('/api/subjects').send({ name: 'Con tareas' })).body as Subject
        const task = (await request(app).post('/api/tasks').send({ title: 'Ligada', subjectId: subject.id })).body as Task
        const res = await request(app).delete(`/api/subjects/${subject.id}`)
        expect(res.status).toBe(409)
        expect(((await request(app).get(`/api/tasks/${task.id}`)).body as Task).subjectId).toBe(subject.id)
      })
    })
  })
}
