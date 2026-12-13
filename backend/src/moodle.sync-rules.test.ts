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
// El reloj está FIJADO (`clock`): archivedAt y el plazo de 2 días no dependen
// de cuándo se ejecuten las pruebas.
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
import type { ArchivedTask, Task } from './types/index.js'

type App = ReturnType<typeof createApp>
type Fixture = '1-inicial' | '2-siguiente' | '3-reaparece' | 'vacio'

const fixture = (name: Fixture) => readFileSync(new URL(`../fixtures/sync/${name}.ics`, import.meta.url), 'utf-8')
const uid = (n: number) => `${n}@moodle.ejemplo.edu`
const URL_WITH_TOKEN = 'https://moodle.ejemplo.edu/export?authtoken=SECRETO123'
const T0 = new Date('2026-11-01T12:00:00.000Z')
const TWO_DAYS = 2 * 24 * 60 * 60 * 1000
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
      const res = await request(app).post('/api/moodle/sync')
      expect(res.status).toBe(200)
      return res.body
    }
    const visible = async (): Promise<Task[]> => (await request(app).get('/api/tasks')).body
    const archived = async (): Promise<ArchivedTask[]> => (await request(app).get('/api/tasks/archived')).body
    const visibleByUid = async (n: number) => (await visible()).find((t) => t.externalUid === uid(n))
    const archivedByUid = async (n: number) => (await archived()).find((t) => t.externalUid === uid(n))
    const subjectName = async (id: string) =>
      ((await request(app).get('/api/subjects')).body as { id: string; name: string }[]).find((s) => s.id === id)?.name

    // --- Nueva / idempotencia ------------------------------------------------
    it('nueva: la primera sincronización crea una tarea por evento', async () => {
      expect(await sync('1-inicial')).toMatchObject({ processed: 5, created: 5, updated: 0, archived: 0 })
      const imported = (await visible()).filter((t) => t.source === 'moodle')
      expect(imported.map((t) => t.externalUid).sort()).toEqual([2000, 2001, 2002, 2003, 2004].map(uid))
      expect(imported.every((t) => t.archivedAt === null && t.priority === 'medium')).toBe(true)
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
      })
      expect(await visible()).toEqual(before) // también updatedAt
    })

    // --- Cambiada ------------------------------------------------------------
    it('cambiada: Moodle pisa título, descripción, fecha y materia; se conservan prioridad y completada', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      await request(app)
        .put(`/api/tasks/${task.id}`)
        .send({ title: 'Mi título', description: 'Mis notas', dueDate: '2030-01-01', priority: 'high' })
      await request(app).patch(`/api/tasks/${task.id}/toggle`)

      expect(await sync('2-siguiente')).toMatchObject({ updated: 1 })
      const after = (await visibleByUid(2001))!
      expect(after).toMatchObject({
        id: task.id,
        title: 'Entrega 1: modelo E-R (ampliada)',
        description: 'Sube el PDF. Nuevo plazo.',
        dueDate: '2026-11-07',
        priority: 'high',
        completed: true,
      })
      expect(await subjectName(after.subjectId)).toBe('Ingeniería de Software')
    })

    // --- Completada ----------------------------------------------------------
    it('completada: una tarea que marcaste como hecha no se recrea y sigue completada', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2003))!
      await request(app).patch(`/api/tasks/${task.id}/toggle`)

      await sync('2-siguiente')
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
      expect(await archivedByUid(2004)).toBeUndefined()
    })

    it('borrar una tarea manual no deja lápida ni afecta a la sincronización', async () => {
      const subject = (await request(app).post('/api/subjects').send({ name: 'Manual' })).body
      const manual = (await request(app).post('/api/tasks').send({ title: 'Mía', subjectId: subject.id })).body
      expect((await request(app).delete(`/api/tasks/${manual.id}`)).status).toBe(204)
      expect(await sync('1-inicial')).toMatchObject({ created: 5, dismissed: 0 })
    })

    // --- Desaparecida (archivo) ----------------------------------------------
    it('desaparecida: se archiva con su fecha si cae dentro de la ventana; fuera de ella no', async () => {
      await sync('1-inicial')
      clock = new Date(T0.getTime() + 60_000)
      expect(await sync('2-siguiente')).toMatchObject({ archived: 1 })

      // 2002 (10 nov) está en la ventana 7–25 nov: archivada y fuera de la lista.
      expect(await visibleByUid(2002)).toBeUndefined()
      expect(await archivedByUid(2002)).toMatchObject({ archivedAt: clock.toISOString(), readyToDelete: false })
      // 2000 (1 nov) queda fuera de la ventana: sigue visible.
      expect(await visibleByUid(2000)).toMatchObject({ archivedAt: null })
    })

    it('las tareas manuales nunca se archivan, aunque su fecha caiga en la ventana', async () => {
      const subject = (await request(app).post('/api/subjects').send({ name: 'Manual' })).body
      const manual = (await request(app).post('/api/tasks').send({ title: 'Mía', subjectId: subject.id, dueDate: '2026-11-10' }))
        .body
      await sync('1-inicial')
      await sync('2-siguiente')
      expect((await visible()).find((t) => t.id === manual.id)).toMatchObject({ archivedAt: null })
    })

    it('plazo de revisión: lista para borrar justo a los 2 días, no un milisegundo antes', async () => {
      await sync('1-inicial')
      await sync('2-siguiente') // archiva 2002 en T0
      const task = (await archivedByUid(2002))!
      expect(task.deletableAt).toBe(new Date(T0.getTime() + TWO_DAYS).toISOString())

      clock = new Date(T0.getTime() + TWO_DAYS - 1)
      expect(await archivedByUid(2002)).toMatchObject({ readyToDelete: false })
      clock = new Date(T0.getTime() + TWO_DAYS)
      expect(await archivedByUid(2002)).toMatchObject({ readyToDelete: true })
      // Pasado el plazo NO se borra sola.
      await sync('2-siguiente')
      expect(await archivedByUid(2002)).toBeDefined()
    })

    it('borrar una tarea archivada la elimina y no se recrea aunque reaparezca', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const task = (await archivedByUid(2002))!
      expect((await request(app).delete(`/api/tasks/${task.id}`)).status).toBe(204)
      expect(await sync('3-reaparece')).toMatchObject({ dismissed: 1, restored: 0, created: 0 })
      expect(await visibleByUid(2002)).toBeUndefined()
    })

    // --- Confirmar -----------------------------------------------------------
    it('confirmar: la saca del archivo y la siguiente sincronización no la vuelve a archivar', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const task = (await archivedByUid(2002))!

      const res = await request(app).post(`/api/tasks/${task.id}/confirm`)
      expect(res.status).toBe(200)
      expect(res.body).toMatchObject({ archivedAt: null, confirmedAt: T0.toISOString() })
      expect(await visibleByUid(2002)).toBeDefined()

      expect(await sync('2-siguiente')).toMatchObject({ archived: 0 })
      expect(await archivedByUid(2002)).toBeUndefined()
    })

    it('confirmar: 409 si la tarea no está archivada y 404 si no existe', async () => {
      await sync('1-inicial')
      const task = (await visibleByUid(2001))!
      expect((await request(app).post(`/api/tasks/${task.id}/confirm`)).status).toBe(409)
      expect((await request(app).post(`/api/tasks/${randomUUID()}/confirm`)).status).toBe(404)
      expect((await request(app).post('/api/tasks/hola/confirm')).status).toBe(404)
    })

    // --- Reaparece -----------------------------------------------------------
    it('reaparece: una tarea archivada que vuelve al calendario sale sola del archivo', async () => {
      await sync('1-inicial')
      await sync('2-siguiente')
      const task = (await archivedByUid(2002))!

      expect(await sync('3-reaparece')).toMatchObject({ restored: 1, archived: 0, created: 0 })
      expect(await visibleByUid(2002)).toMatchObject({ id: task.id, archivedAt: null })
      expect(await archived()).toEqual([])
    })

    // --- Protección ----------------------------------------------------------
    it('calendario vacío: no se archiva nada', async () => {
      await sync('1-inicial')
      expect(await sync('vacio')).toMatchObject({ processed: 0, archived: 0 })
      expect(await archived()).toEqual([])
      expect((await visible()).filter((t) => t.source === 'moodle')).toHaveLength(5)
    })

    it('descarga fallida: error y no se archiva nada', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      await sync('1-inicial')
      feed = new FeedError('timeout')
      expect((await request(app).post('/api/moodle/sync')).status).toBe(504)
      expect(await archived()).toEqual([])
      vi.restoreAllMocks()
    })
  })
}
