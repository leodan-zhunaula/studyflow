// =============================================================================
// moodle.time.sync.test.ts — CP-007: la hora de entrega de Moodle al sincronizar
// =============================================================================
// Moodle manda la hora en UTC; la tarea la guarda en la zona del estudiante
// (`Settings.timezone`). Casos: importar con hora, cambiar de zona, completar la
// hora de tareas viejas sin llenar la Revisión de avisos, y respetar lo que el
// estudiante decidió. Memoria + PostgreSQL.
// -----------------------------------------------------------------------------
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createTestBackends, USER_A } from './testing/backends.js'
import type { ReviewItem, Task } from './types/index.js'

// Un calendario con eventos; `start` es el valor de DTSTART tal cual lo manda Moodle.
const calendar = (events: { uid: number; title?: string; start: string }[]) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT',
      `UID:${e.uid}@moodle.ejemplo.edu`,
      `SUMMARY:${e.title ?? `Entrega ${e.uid}`}`,
      'DESCRIPTION:',
      'DTSTAMP:20261020T120000Z',
      e.start,
      'CATEGORIES:Bases de Datos',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n')

const ALL_DAY = 'DTSTART;VALUE=DATE:20261030' // 30 oct, sin hora
const TIMED = 'DTSTART:20261031T045900Z' // 04:59 UTC del 31 = 23:59 del 30 en Guayaquil
const TIMED_LATER = 'DTSTART:20261031T225900Z' // 22:59 UTC del 31 = 17:59 del 31 en Guayaquil

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`CP-007 · hora de Moodle (${backend.name})`, () => {
    let app: ReturnType<typeof createApp>
    let feed: string

    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      feed = calendar([{ uid: 1, start: TIMED }])
      app = createApp(await backend.fresh(), {
        defaultUserId: USER_A,
        moodleIcalUrl: 'https://moodle.ejemplo.edu/x',
        moodleFetcher: async () => feed,
        now: () => new Date('2026-10-20T12:00:00.000Z'),
      })
      // La memoria trae «Bases de Datos»; PostgreSQL no: así los dos tienen la misma materia.
      const subjects = (await request(app).get('/api/subjects')).body as { name: string }[]
      if (!subjects.some((s) => s.name === 'Bases de Datos')) await request(app).post('/api/subjects').send({ name: 'Bases de Datos' })
    })

    const sync = async () => {
      const res = await request(app).post('/api/moodle/sync')
      expect(res.status).toBe(200)
      return res.body
    }
    const imported = async (n = 1) =>
      ((await request(app).get('/api/tasks')).body as Task[]).find((t) => t.externalUid === `${n}@moodle.ejemplo.edu`)!
    const changed = async () => (await request(app).get('/api/review?type=changed')).body as ReviewItem[]
    const setZone = (timezone: string) => request(app).put('/api/settings').send({ timezone })

    it('importa fecha Y hora en la zona del estudiante (por defecto Guayaquil)', async () => {
      await sync()
      expect(await imported()).toMatchObject({ dueDate: '2026-10-30', dueTime: '23:59' })
    })

    it('con otra zona en los ajustes, la misma hora se lee distinto (y puede cambiar el día)', async () => {
      await setZone('Asia/Tokyo')
      await sync()
      expect(await imported()).toMatchObject({ dueDate: '2026-10-31', dueTime: '13:59' })
    })

    it('un evento de día completo no trae hora: vence al final del día', async () => {
      feed = calendar([{ uid: 1, start: ALL_DAY }])
      await sync()
      expect(await imported()).toMatchObject({ dueDate: '2026-10-30', dueTime: null })
    })

    it('sincronizar otra vez no cambia nada ni avisa', async () => {
      await sync()
      const before = await imported()
      expect(await sync()).toMatchObject({ created: 0, updated: 0, skipped: 1, review: { changed: 0 } })
      expect(await imported()).toEqual(before)
    })

    it('«vencida» con hora: la tarea sigue siendo la misma, con la hora exacta', async () => {
      feed = calendar([{ uid: 1, start: TIMED_LATER }])
      await sync()
      expect(await imported()).toMatchObject({ dueDate: '2026-10-31', dueTime: '17:59' })
    })

    describe('tareas importadas ANTES de que Moodle mandara la hora', () => {
      // Se simula con un evento de día completo que luego pasa a traer hora el MISMO día.
      const SAME_DAY_TIMED = 'DTSTART:20261031T045900Z' // → 30 oct 23:59

      it('sin tocar: se completa la hora en silencio (updated, sin avisos)', async () => {
        feed = calendar([{ uid: 1, start: ALL_DAY }])
        await sync()
        feed = calendar([{ uid: 1, start: SAME_DAY_TIMED }])
        expect(await sync()).toMatchObject({ updated: 1, review: { changed: 0 } })
        expect(await imported()).toMatchObject({ dueDate: '2026-10-30', dueTime: '23:59' })
      })

      it('completada: sigue completada, recibe la hora y NO llena la Revisión de avisos', async () => {
        feed = calendar([{ uid: 1, start: ALL_DAY }])
        await sync()
        const task = await imported()
        await request(app).patch(`/api/tasks/${task.id}/toggle`)

        feed = calendar([{ uid: 1, start: SAME_DAY_TIMED }])
        expect(await sync()).toMatchObject({ review: { changed: 0 } })
        expect(await imported()).toMatchObject({ completed: true, dueDate: '2026-10-30', dueTime: '23:59' })
        expect(await changed()).toEqual([])
      })

      it('si editaste el título, Moodle completa la hora pero tu título se respeta, sin aviso', async () => {
        feed = calendar([{ uid: 1, start: ALL_DAY }])
        await sync()
        const task = await imported()
        await request(app).put(`/api/tasks/${task.id}`).send({ title: 'Mi título' })

        feed = calendar([{ uid: 1, start: SAME_DAY_TIMED }])
        await sync()
        expect(await imported()).toMatchObject({ title: 'Mi título', dueTime: '23:59' })
        expect(await changed()).toEqual([])
      })

      it('si TÚ pusiste una hora, Moodle no la pisa: aviso «Cambió en Moodle» con las dos horas', async () => {
        feed = calendar([{ uid: 1, start: ALL_DAY }])
        await sync()
        const task = await imported()
        await request(app).put(`/api/tasks/${task.id}`).send({ dueTime: '10:00' })

        feed = calendar([{ uid: 1, start: SAME_DAY_TIMED }])
        expect(await sync()).toMatchObject({ review: { changed: 1 } })
        expect(await imported()).toMatchObject({ dueTime: '10:00' }) // tu hora sigue
        const [item] = await changed()
        expect(item.changes).toEqual([{ field: 'dueTime', before: '10:00', after: '23:59' }])
      })

      it('si Moodle además cambia el DÍA de una completada, sí avisa (con fecha y hora)', async () => {
        feed = calendar([{ uid: 1, start: ALL_DAY }])
        await sync()
        const task = await imported()
        await request(app).patch(`/api/tasks/${task.id}/toggle`)

        feed = calendar([{ uid: 1, start: TIMED_LATER }]) // 31 oct 17:59
        expect(await sync()).toMatchObject({ review: { changed: 1 } })
        expect(await imported()).toMatchObject({ completed: true, dueDate: '2026-10-30', dueTime: null })
        const [item] = await changed()
        expect(item.changes).toEqual(
          expect.arrayContaining([
            { field: 'dueDate', before: '2026-10-30', after: '2026-10-31' },
            { field: 'dueTime', before: null, after: '17:59' },
          ]),
        )
      })
    })

    it('el aviso solo lista lo que MOODLE cambió: si editaste el título y Moodle mueve la fecha, el título no aparece', async () => {
      feed = calendar([{ uid: 1, start: ALL_DAY }])
      await sync()
      const task = await imported()
      await request(app).put(`/api/tasks/${task.id}`).send({ title: 'Mi título' })

      feed = calendar([{ uid: 1, start: 'DTSTART;VALUE=DATE:20261105' }]) // Moodle solo cambia la fecha
      expect(await sync()).toMatchObject({ review: { changed: 1 } })
      const [item] = await changed()
      expect(item.changes).toEqual([{ field: 'dueDate', before: '2026-10-30', after: '2026-11-05' }])

      // «Aceptar lo de Moodle» cambia la fecha y NO revierte tu título.
      const res = await request(app).post(`/api/review/${item.id}/resolve`).send({ action: 'acceptMoodle' })
      expect(res.body.task).toMatchObject({ title: 'Mi título', dueDate: '2026-11-05' })
    })

    it('al cambiar tu zona horaria, las tareas que no tocaste se re-leen en la zona nueva sin avisar', async () => {
      await sync()
      expect(await imported()).toMatchObject({ dueDate: '2026-10-30', dueTime: '23:59' })
      await setZone('Asia/Tokyo')
      expect(await sync()).toMatchObject({ updated: 1, review: { changed: 0 } })
      expect(await imported()).toMatchObject({ dueDate: '2026-10-31', dueTime: '13:59' })
    })

    it('una hora que Moodle cambia en una tarea que no tocaste se aplica', async () => {
      await sync()
      feed = calendar([{ uid: 1, start: TIMED_LATER }])
      expect(await sync()).toMatchObject({ updated: 1 })
      expect(await imported()).toMatchObject({ dueDate: '2026-10-31', dueTime: '17:59' })
    })
  })
}
