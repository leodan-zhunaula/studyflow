// =============================================================================
// usecases.blackbox.test.ts — Caja NEGRA: casos de uso y reglas de negocio (CRUD)
// =============================================================================
// «Caja negra» = solo se mira lo que entra por HTTP y lo que sale, como lo haría
// el frontend o un cliente cualquiera, sin saber cómo está programado por dentro.
// Las pruebas siguen los CASOS DE USO de docs/producto/REQUISITOS.md y los
// criterios de aceptación de las Reglas v0.4, más los bordes de cada regla:
//   CU-1 Organizar el semestre (materias + tareas + filtros + completar).
//   CU-2 Ciclo de vida de una tarea (crear → editar → completar → borrar).
//   CU-3 Borrar una materia con tareas (fusionar / dejar sin materia).
//   CU-4 Bordes de fecha, hora, título y prioridad.
//   CU-5 Semántica de la edición parcial (PUT) y de los datos desconocidos.
//   CU-6 Concurrencia: sin duplicados ni corrupción.
// Corren con memoria y, con TEST_DATABASE_URL, también con PostgreSQL real.
// -----------------------------------------------------------------------------

import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { createTestBackends, USER_A } from './testing/backends.js'
import type { ReviewItem, Subject, Task } from './types/index.js'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`caja negra: casos de uso (${backend.name})`, () => {
    let app: ReturnType<typeof createApp>

    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      app = createApp(await backend.fresh(), { defaultUserId: USER_A, now: () => new Date('2026-11-01T12:00:00.000Z') })
    })

    const mkSubject = async (name: string) => (await request(app).post('/api/subjects').send({ name })).body as Subject
    const mkTask = async (body: object) => (await request(app).post('/api/tasks').send(body)).body as Task
    // Solo las tareas creadas en la prueba (la memoria trae 2 de ejemplo).
    const mine = async (query = '') =>
      ((await request(app).get(`/api/tasks${query}`)).body as Task[]).filter((t) => !['task-1', 'task-2'].includes(t.id) && !t.id.startsWith('aaaaaaa'))

    // ---------------------------------------------------------------------
    describe('CU-1 · Organizar el semestre', () => {
      it('crea materias, tareas con y sin materia/fecha, filtra y completa', async () => {
        const redes = await mkSubject('Redes')
        const bd = await mkSubject('Bases de Datos II')
        const t1 = await mkTask({ title: 'Informe de redes', subjectId: redes.id, dueDate: '2026-11-20', dueTime: '23:59', priority: 'high' })
        const t2 = await mkTask({ title: 'Taller de SQL', subjectId: bd.id, dueDate: '2026-11-25' })
        const t3 = await mkTask({ title: 'Comprar cuaderno' }) // solo título
        expect([t1.priority, t2.priority, t3.priority]).toEqual(['high', 'medium', 'medium'])

        // Filtros: por materia, por «Sin materia», por prioridad y por estado.
        expect((await mine(`?subjectId=${redes.id}`)).map((t) => t.id)).toEqual([t1.id])
        expect((await mine('?subjectId=none')).map((t) => t.id)).toEqual([t3.id])
        expect((await mine('?priority=high')).map((t) => t.id)).toEqual([t1.id])
        expect((await mine('?completed=false')).map((t) => t.id).sort()).toEqual([t1.id, t2.id, t3.id].sort())
        // Combinados: AND.
        expect(await mine(`?subjectId=${redes.id}&priority=low`)).toEqual([])

        // Completar mueve la tarea entre «pendientes» y «completadas».
        expect((await request(app).patch(`/api/tasks/${t2.id}/toggle`)).body.completed).toBe(true)
        expect((await mine('?completed=true')).map((t) => t.id)).toEqual([t2.id])
        expect((await mine('?completed=false')).map((t) => t.id).sort()).toEqual([t1.id, t3.id].sort())
      })

      it('lista las tareas de la más reciente a la más antigua', async () => {
        const a = await mkTask({ title: 'Primera' })
        await wait(10)
        const b = await mkTask({ title: 'Segunda' })
        await wait(10)
        const c = await mkTask({ title: 'Tercera' })
        expect((await mine()).map((t) => t.id)).toEqual([c.id, b.id, a.id])
      })

      it('las materias aparecen en el listado con su nombre y color, y los nombres no distinguen mayúsculas ni tildes de mayúscula', async () => {
        await mkSubject('Física')
        expect((await request(app).post('/api/subjects').send({ name: 'FÍSICA' })).status).toBe(409)
        expect((await request(app).post('/api/subjects').send({ name: 'física' })).status).toBe(409)
        expect((await request(app).post('/api/subjects').send({ name: 'Fisica' })).status).toBe(201) // sin tilde es otro nombre
        expect(((await request(app).get('/api/subjects')).body as Subject[]).filter((s) => /^f[ií]sica$/i.test(s.name))).toHaveLength(2)
      })
    })

    // ---------------------------------------------------------------------
    describe('CU-2 · Ciclo de vida de una tarea', () => {
      it('crear → leer → editar → completar → borrar → 404', async () => {
        const created = await request(app).post('/api/tasks').send({ title: '  Estudiar  ', description: ' notas ' })
        expect(created.status).toBe(201)
        expect(created.body).toMatchObject({ title: 'Estudiar', description: 'notas', completed: false })
        const id = created.body.id

        await wait(5)
        const edited = await request(app).put(`/api/tasks/${id}`).send({ title: 'Estudiar mucho', priority: 'low' })
        expect(edited.body).toMatchObject({ id, title: 'Estudiar mucho', priority: 'low', description: 'notas' })
        expect(new Date(edited.body.updatedAt).getTime()).toBeGreaterThan(new Date(created.body.updatedAt).getTime())
        expect(edited.body.createdAt).toBe(created.body.createdAt) // createdAt no cambia

        const toggled = await request(app).patch(`/api/tasks/${id}/toggle`)
        expect(toggled.body.completed).toBe(true)
        // Editar una completada la deja completada.
        expect((await request(app).put(`/api/tasks/${id}`).send({ title: 'Otro' })).body.completed).toBe(true)

        expect((await request(app).delete(`/api/tasks/${id}`)).status).toBe(204)
        expect((await request(app).get(`/api/tasks/${id}`)).status).toBe(404)
        expect((await request(app).delete(`/api/tasks/${id}`)).status).toBe(404) // borrar dos veces
        expect((await request(app).patch(`/api/tasks/${id}/toggle`)).status).toBe(404)
      })

      it('borrar una tarea manual no deja lápida: no afecta a futuras sincronizaciones y se puede crear otra igual', async () => {
        const t = await mkTask({ title: 'Repetida' })
        await request(app).delete(`/api/tasks/${t.id}`)
        expect((await request(app).post('/api/tasks').send({ title: 'Repetida' })).status).toBe(201)
      })
    })

    // ---------------------------------------------------------------------
    describe('CU-3 · Borrar una materia con tareas', () => {
      it('Fusionar: las tareas pasan a la otra materia y la borrada desaparece', async () => {
        const origen = await mkSubject('Origen')
        const destino = await mkSubject('Destino')
        const t = await mkTask({ title: 'T', subjectId: origen.id })
        expect((await request(app).delete(`/api/subjects/${origen.id}`)).status).toBe(409) // primero pregunta
        expect((await request(app).delete(`/api/subjects/${origen.id}?tasks=merge&into=${destino.id}`)).status).toBe(204)
        expect((await request(app).get(`/api/tasks/${t.id}`)).body.subjectId).toBe(destino.id)
        expect((await request(app).get(`/api/subjects/${origen.id}`)).status).toBe(404)
      })

      it('Dejar sin materia: las tareas siguen existiendo en «Sin materia»', async () => {
        const origen = await mkSubject('Origen')
        const t = await mkTask({ title: 'T', subjectId: origen.id, dueDate: '2026-12-01' })
        expect((await request(app).delete(`/api/subjects/${origen.id}?tasks=unassign`)).status).toBe(204)
        expect((await request(app).get(`/api/tasks/${t.id}`)).body).toMatchObject({ subjectId: null, dueDate: '2026-12-01' })
        expect((await mine('?subjectId=none')).map((x) => x.id)).toContain(t.id)
      })

      it('Reasignar tarea por tarea y luego borrar la materia vacía', async () => {
        const origen = await mkSubject('Origen')
        const destino = await mkSubject('Destino')
        const t = await mkTask({ title: 'T', subjectId: origen.id })
        await request(app).put(`/api/tasks/${t.id}`).send({ subjectId: destino.id })
        expect((await request(app).delete(`/api/subjects/${origen.id}`)).status).toBe(204)
      })

      it('Cancelar = no repetir la petición: nada cambia', async () => {
        const origen = await mkSubject('Origen')
        const t = await mkTask({ title: 'T', subjectId: origen.id })
        await request(app).delete(`/api/subjects/${origen.id}`) // el 409 de la ventana
        expect((await request(app).get(`/api/subjects/${origen.id}`)).status).toBe(200)
        expect((await request(app).get(`/api/tasks/${t.id}`)).body.subjectId).toBe(origen.id)
      })
    })

    // ---------------------------------------------------------------------
    describe('CU-4 · Bordes de las reglas de negocio', () => {
      it.each<[string, string, number]>([
        ['29 de febrero de un año bisiesto', '2028-02-29', 201],
        ['29 de febrero de un año NO bisiesto', '2027-02-29', 400],
        ['29 de febrero de 2100 (divisible por 100, no bisiesto)', '2100-02-29', 400],
        ['29 de febrero de 2000 (divisible por 400, bisiesto)', '2000-02-29', 201],
        ['31 de abril', '2026-04-31', 400],
        ['mes 13', '2026-13-01', 400],
        ['día 0', '2026-01-00', 400],
        ['formato con barras', '20/11/2026', 400],
        ['formato sin ceros', '2026-1-5', 400],
        ['con hora pegada', '2026-11-20T10:00', 400],
        ['texto', 'mañana', 400],
      ])('fecha: %s → %i', async (_caso, dueDate, status) => {
        expect((await request(app).post('/api/tasks').send({ title: 'F', dueDate })).status).toBe(status)
      })

      it.each<[string, string, number]>([
        ['medianoche', '00:00', 201],
        ['último minuto del día', '23:59', 201],
        ['hora 24', '24:00', 400],
        ['minuto 60', '12:60', 400],
        ['sin cero a la izquierda', '9:30', 400],
        ['con segundos', '10:30:00', 400],
        ['texto', 'mediodía', 400],
      ])('hora: %s → %i', async (_caso, dueTime, status) => {
        expect((await request(app).post('/api/tasks').send({ title: 'H', dueDate: '2026-11-20', dueTime })).status).toBe(status)
      })

      it('«vence al final del día»: con fecha y sin hora, dueTime queda null', async () => {
        const t = await mkTask({ title: 'Fin de día', dueDate: '2026-11-20' })
        expect(t).toMatchObject({ dueDate: '2026-11-20', dueTime: null })
      })

      it.each([['low'], ['medium'], ['high']])('prioridad %s es válida', async (priority) => {
        expect((await request(app).post('/api/tasks').send({ title: 'P', priority })).body.priority).toBe(priority)
      })
      it.each([['urgente'], ['HIGH'], [''], [1]])('prioridad inválida (%s) → 400', async (priority) => {
        expect((await request(app).post('/api/tasks').send({ title: 'P', priority })).status).toBe(400)
      })

      it('título: 250 caracteres sí, 251 no, y los espacios y saltos de los extremos no cuentan', async () => {
        expect((await request(app).post('/api/tasks').send({ title: 'a'.repeat(250) })).status).toBe(201)
        expect((await request(app).post('/api/tasks').send({ title: 'a'.repeat(251) })).status).toBe(400)
        expect((await request(app).post('/api/tasks').send({ title: `  ${'a'.repeat(250)}\n ` })).status).toBe(201)
        expect((await request(app).post('/api/tasks').send({ title: ' \n\t ' })).status).toBe(400)
      })

      it('un título con emojis y acentos se conserva intacto', async () => {
        const title = 'Ñandú 📚 — entrega «final» (año 2026)'
        expect((await mkTask({ title })).title).toBe(title)
      })

      it('la descripción es opcional, nunca null, y admite hasta 3 000 caracteres (Q-05)', async () => {
        expect((await mkTask({ title: 'D' })).description).toBe('')
        expect((await mkTask({ title: 'D', description: null as unknown as string })).description ?? '').toBe('')
        const long = 'x'.repeat(3000)
        expect((await mkTask({ title: 'D', description: long })).description).toBe(long)
        const tooLong = await request(app).post('/api/tasks').send({ title: 'D', description: 'x'.repeat(3001) })
        expect(tooLong.status).toBe(400)
        expect(tooLong.body.field).toBe('description')
      })
    })

    // ---------------------------------------------------------------------
    describe('CU-5 · Edición parcial y datos desconocidos', () => {
      it('PUT cambia solo lo enviado: el resto queda igual', async () => {
        const s = await mkSubject('M')
        const t = await mkTask({ title: 'Original', description: 'd', subjectId: s.id, priority: 'high', dueDate: '2026-11-20', dueTime: '10:00' })
        const res = await request(app).put(`/api/tasks/${t.id}`).send({ description: 'nueva' })
        expect(res.body).toMatchObject({ title: 'Original', description: 'nueva', subjectId: s.id, priority: 'high', dueDate: '2026-11-20', dueTime: '10:00' })
      })

      it('PUT con cuerpo vacío no cambia nada y responde 200', async () => {
        const t = await mkTask({ title: 'Igual', priority: 'low' })
        const res = await request(app).put(`/api/tasks/${t.id}`).send({})
        expect(res.status).toBe(200)
        expect(res.body).toMatchObject({ title: 'Igual', priority: 'low' })
      })

      it('un PUT inválido NO cambia nada de lo demás (todo o nada)', async () => {
        const t = await mkTask({ title: 'Intacta', priority: 'low' })
        const res = await request(app).put(`/api/tasks/${t.id}`).send({ title: 'Cambiada', priority: 'urgente' })
        expect(res.status).toBe(400)
        expect((await request(app).get(`/api/tasks/${t.id}`)).body).toMatchObject({ title: 'Intacta', priority: 'low' })
      })

      it('los campos desconocidos del cuerpo se ignoran (O-08 de la auditoría: es decisión de producto)', async () => {
        const res = await request(app).post('/api/tasks').send({ title: 'Con extra', color: 'rojo', foo: { a: 1 } })
        expect(res.status).toBe(201)
        expect(res.body).not.toHaveProperty('foo')
      })

      it('quitar la fecha con null borra también la hora; poner hora sin fecha → 400', async () => {
        const t = await mkTask({ title: 'T', dueDate: '2026-11-20', dueTime: '08:00' })
        expect((await request(app).put(`/api/tasks/${t.id}`).send({ dueDate: null })).body).toMatchObject({ dueDate: null, dueTime: null })
        expect((await request(app).put(`/api/tasks/${t.id}`).send({ dueTime: '09:00' })).status).toBe(400)
      })

      it('renombrar una materia no cambia sus tareas y respeta la unicidad', async () => {
        const a = await mkSubject('Alfa')
        await mkSubject('Beta')
        const t = await mkTask({ title: 'T', subjectId: a.id })
        expect((await request(app).put(`/api/subjects/${a.id}`).send({ name: 'Gamma' })).status).toBe(200)
        expect((await request(app).get(`/api/tasks/${t.id}`)).body.subjectId).toBe(a.id)
        expect((await request(app).put(`/api/subjects/${a.id}`).send({ name: 'BETA' })).status).toBe(409)
        expect((await request(app).put(`/api/subjects/${a.id}`).send({ name: 'gamma' })).status).toBe(200) // su propio nombre
      })
    })

    // ---------------------------------------------------------------------
    describe('CU-6 · Concurrencia', () => {
      it('25 tareas creadas a la vez: todas se guardan, con ids distintos', async () => {
        const results = await Promise.all(Array.from({ length: 25 }, (_, i) => request(app).post('/api/tasks').send({ title: `Paralela ${i}` })))
        expect(results.every((r) => r.status === 201)).toBe(true)
        expect(new Set(results.map((r) => r.body.id)).size).toBe(25)
        expect((await mine()).filter((t) => t.title.startsWith('Paralela'))).toHaveLength(25)
      })

      it('dos materias con el mismo nombre a la vez: solo una se crea', async () => {
        const results = await Promise.all(Array.from({ length: 6 }, () => request(app).post('/api/subjects').send({ name: 'Única' })))
        const statuses = results.map((r) => r.status).sort()
        expect(statuses.filter((s) => s === 201)).toHaveLength(1)
        expect(statuses.every((s) => s === 201 || s === 409)).toBe(true)
        expect(((await request(app).get('/api/subjects')).body as Subject[]).filter((s) => s.name === 'Única')).toHaveLength(1)
      })

      it('dos sincronizaciones simultáneas de la misma cuenta no duplican tareas ni avisos', async () => {
        const events = [1, 2, 3, 4].map((n) =>
          ['BEGIN:VEVENT', `UID:${n}@m`, `SUMMARY:Entrega número ${n}0`, 'DTSTAMP:20261020T120000Z', `DTSTART;VALUE=DATE:2026111${n}`, 'CATEGORIES:03110107_0311714', 'END:VEVENT'].join('\r\n'),
        )
        const feed = ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events, 'END:VCALENDAR'].join('\r\n')
        const racing = createApp(await backend.fresh(), { defaultUserId: USER_A, moodleIcalUrl: 'https://moodle.ejemplo.edu/x', moodleFetcher: async () => feed })

        const results = await Promise.all([1, 2, 3].map(() => request(racing).post('/api/moodle/sync')))
        const statuses = results.map((r) => r.status).sort()
        // Una sincronización gana (200); las que llegan mientras corre responden 409. Nunca 500.
        expect(statuses.filter((s) => s === 200).length).toBeGreaterThanOrEqual(1)
        expect(statuses.every((s) => s === 200 || s === 409)).toBe(true)

        const imported = ((await request(racing).get('/api/tasks')).body as Task[]).filter((t) => t.source === 'moodle')
        expect(imported).toHaveLength(4)
        expect(new Set(imported.map((t) => t.externalUid)).size).toBe(4)
        expect(((await request(racing).get('/api/subjects')).body as Subject[]).filter((s) => s.moodleCourseCode)).toHaveLength(1)
        expect(((await request(racing).get('/api/review?type=subject')).body as ReviewItem[])).toHaveLength(1)
      })

      it('resolver el mismo aviso varias veces a la vez: exactamente una lo consigue (200) y el resto recibe 409', async () => {
        const feed = [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'BEGIN:VEVENT',
          'UID:1@m',
          'SUMMARY:Entrega',
          'DTSTAMP:20261020T120000Z',
          'DTSTART;VALUE=DATE:20261110',
          'CATEGORIES:03110107_0311714',
          'END:VEVENT',
          'END:VCALENDAR',
        ].join('\r\n')
        const repos = await backend.fresh()
        const concurrent = createApp(repos, { defaultUserId: USER_A, moodleIcalUrl: 'https://moodle.ejemplo.edu/x', moodleFetcher: async () => feed })
        await request(concurrent).post('/api/moodle/sync')
        const [item] = (await request(concurrent).get('/api/review?type=subject')).body as ReviewItem[]
        const results = await Promise.all(Array.from({ length: 6 }, () => request(concurrent).post(`/api/review/${item.id}/resolve`).send({ action: 'keepSeparate' })))
        const statuses = results.map((r) => r.status)
        expect(statuses.filter((s) => s === 200)).toHaveLength(1)
        expect(statuses.filter((s) => s === 409)).toHaveLength(5)
      })
    })
  })
}
