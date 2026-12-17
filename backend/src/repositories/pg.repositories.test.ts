// =============================================================================
// pg.repositories.test.ts — Pruebas de los repositorios contra PostgreSQL REAL
// =============================================================================
// Se ejecutan SOLO si defines TEST_DATABASE_URL; si no, se omiten (así
// `npm test` sigue funcionando sin base de datos). Ejemplo (PowerShell):
//
//   $env:TEST_DATABASE_URL = "postgres://usuario:clave@localhost:5432/studyflow_dev"
//   npm test
//
// ¿ES SEGURO APUNTAR A studyflow_dev? Sí: cada ejecución crea un ESQUEMA
// temporal (`test_xxxx`), aplica db/schema.sql ahí dentro, y al terminar lo
// borra. Las tablas de `public` (tus datos) ni se tocan. El `search_path` de
// la conexión hace que `tasks` signifique `test_xxxx.tasks`.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import request from 'supertest'
import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../app.js'
import { DEFAULT_ACCOUNT_ID } from '../config/env.js'
import { runMigrations } from '../db/migrate.js'
import { ConflictError } from '../errors/AppError.js'
import { createPgRepositories, type Repositories } from './index.js'
import type { Subject, Task } from '../types/index.js'

const TEST_DB_URL = process.env.TEST_DATABASE_URL
const USER_A = DEFAULT_ACCOUNT_ID
const USER_B = '00000000-0000-4000-8000-000000000002'

describe.skipIf(!TEST_DB_URL)('repositorios PostgreSQL', () => {
  const schema = `test_${randomUUID().replaceAll('-', '').slice(0, 12)}`
  let admin: Pool
  let pool: Pool
  let repos: Repositories

  beforeAll(async () => {
    admin = new Pool({ connectionString: TEST_DB_URL })
    await admin.query(`CREATE SCHEMA ${schema}`)
    pool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${schema}` })
    // schema.sql tiene varias sentencias: sin parámetros, `query` las acepta juntas.
    await pool.query(readFileSync(new URL('../../db/schema.sql', import.meta.url), 'utf8'))
    repos = createPgRepositories(pool)
  })

  afterAll(async () => {
    await pool?.end()
    await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await admin?.end()
  })

  // Cada prueba parte de tablas vacías (TRUNCATE solo afecta al esquema temporal).
  beforeEach(async () => {
    await pool.query('TRUNCATE users, settings, moodle_connections, tasks, subjects, dismissed_external_uids, review_items, moodle_courses CASCADE')
    await pool.query(
      `INSERT INTO users (id, email, name) VALUES
         ($1, 'a@studyflow.local', 'Usuario A'),
         ($2, 'b@studyflow.local', 'Usuario B')`,
      [USER_A, USER_B],
    )
  })

  const newSubject = (name: string, color: Subject['color'] = 'blue', moodleCourseCode: string | null = null): Subject => ({
    id: randomUUID(),
    name,
    color,
    moodleCourseCode,
  })
  const newTask = (subjectId: string | null, over: Partial<Task> = {}): Task => {
    const now = new Date().toISOString()
    return {
      id: randomUUID(),
      title: 'Tarea',
      description: '',
      subjectId,
      priority: 'medium',
      dueDate: null,
      dueTime: null,
      completed: false,
      source: 'manual',
      externalUid: null,
      confirmedAt: null,
      reminders: null,
      reminderAt: null,
      completedAt: null,
      linkedToMoodle: false,
      moodleUpdatedAt: null,
      externalUrl: null,
      createdAt: now,
      updatedAt: now,
      ...over,
    }
  }

  describe('PgSubjectRepository', () => {
    it('crea, lee, lista, actualiza y borra', async () => {
      const created = await repos.subjects.create(USER_A, newSubject('Redes', 'rose'))
      expect(await repos.subjects.findById(USER_A, created.id)).toEqual(created)
      expect(await repos.subjects.findAll(USER_A)).toEqual([created])

      const updated = await repos.subjects.update(USER_A, created.id, { name: 'Redes II' })
      expect(updated).toEqual({ ...created, name: 'Redes II' }) // el color se conserva

      expect(await repos.subjects.delete(USER_A, created.id)).toBe(true)
      expect(await repos.subjects.findById(USER_A, created.id)).toBeNull()
      expect(await repos.subjects.delete(USER_A, created.id)).toBe(false)
    })

    it('un id que no es UUID significa "no existe", no un error 500', async () => {
      expect(await repos.subjects.findById(USER_A, 'hola')).toBeNull()
      expect(await repos.subjects.update(USER_A, 'hola', { name: 'X' })).toBeNull()
      expect(await repos.subjects.delete(USER_A, 'hola')).toBe(false)
    })

    it('nombre repetido sin distinguir mayúsculas → ConflictError (índice único por cuenta)', async () => {
      await repos.subjects.create(USER_A, newSubject('Redes'))
      await expect(repos.subjects.create(USER_A, newSubject('REDES'))).rejects.toBeInstanceOf(ConflictError)
      // Otra cuenta sí puede crear una materia con el mismo nombre.
      await expect(repos.subjects.create(USER_B, newSubject('REDES'))).resolves.toMatchObject({ name: 'REDES' })
    })

    it('borrar una materia con tareas → ConflictError (ON DELETE RESTRICT)', async () => {
      const subject = await repos.subjects.create(USER_A, newSubject('Web'))
      await repos.tasks.create(USER_A, newTask(subject.id))
      await expect(repos.subjects.delete(USER_A, subject.id)).rejects.toBeInstanceOf(ConflictError)
    })

    it('un nombre con comillas o SQL se guarda tal cual (consultas parametrizadas)', async () => {
      const name = `'); DROP TABLE tasks; --`
      const created = await repos.subjects.create(USER_A, newSubject(name))
      expect((await repos.subjects.findById(USER_A, created.id))?.name).toBe(name)
      await expect(pool.query('SELECT 1 FROM tasks')).resolves.toBeTruthy() // la tabla sigue ahí
    })
  })

  describe('PgTaskRepository', () => {
    it('crea y lee con la forma que espera el frontend (camelCase, dueDate texto, fechas ISO)', async () => {
      const subject = await repos.subjects.create(USER_A, newSubject('BD'))
      const task = newTask(subject.id, { title: 'SQL', description: 'JOIN', priority: 'high', dueDate: '2026-10-30' })
      const created = await repos.tasks.create(USER_A, task)

      expect(created).toEqual(task)
      expect(created.dueDate).toBe('2026-10-30') // texto, sin desplazarse un día por la zona horaria
      expect(await repos.tasks.findById(USER_A, task.id)).toEqual(task)
    })

    it('v0.4: la hora vuelve como HH:MM y una tarea puede no tener materia', async () => {
      const task = newTask(null, { dueDate: '2026-11-20', dueTime: '09:05' })
      expect(await repos.tasks.create(USER_A, task)).toEqual(task)
      expect((await repos.tasks.update(USER_A, task.id, { dueTime: null }))?.dueTime).toBeNull()
    })

    it('v0.4: el CHECK impide guardar una hora sin fecha', async () => {
      await expect(repos.tasks.create(USER_A, newTask(null, { dueTime: '10:00' }))).rejects.toThrow()
    })

    it('v0.4: filtro «Sin materia» (IS NULL) y unassignSubject', async () => {
      const subject = await repos.subjects.create(USER_A, newSubject('Web'))
      const loose = await repos.tasks.create(USER_A, newTask(null))
      const linked = await repos.tasks.create(USER_A, newTask(subject.id))
      expect((await repos.tasks.findAll(USER_A, { subjectId: null })).map((t) => t.id)).toEqual([loose.id])

      expect(await repos.tasks.unassignSubject(USER_A, subject.id)).toBe(1)
      expect((await repos.tasks.findById(USER_A, linked.id))?.subjectId).toBeNull()
      // Ya sin tareas, ON DELETE RESTRICT deja borrar la materia.
      expect(await repos.subjects.delete(USER_A, subject.id)).toBe(true)
    })

    it('dueDate null se conserva como null', async () => {
      const subject = await repos.subjects.create(USER_A, newSubject('BD'))
      const created = await repos.tasks.create(USER_A, newTask(subject.id))
      expect(created.dueDate).toBeNull()
    })

    it('findAll ordena por creación descendente y filtra por materia, estado y prioridad', async () => {
      const a = await repos.subjects.create(USER_A, newSubject('A'))
      const b = await repos.subjects.create(USER_A, newSubject('B'))
      const old = await repos.tasks.create(USER_A, newTask(a.id, { createdAt: '2026-10-01T10:00:00.000Z', priority: 'low' }))
      const recent = await repos.tasks.create(
        USER_A,
        newTask(b.id, { createdAt: '2026-10-05T10:00:00.000Z', priority: 'high', completed: true }),
      )

      expect((await repos.tasks.findAll(USER_A)).map((t) => t.id)).toEqual([recent.id, old.id])
      expect((await repos.tasks.findAll(USER_A, { subjectId: a.id })).map((t) => t.id)).toEqual([old.id])
      expect((await repos.tasks.findAll(USER_A, { completed: true })).map((t) => t.id)).toEqual([recent.id])
      expect((await repos.tasks.findAll(USER_A, { priority: 'low' })).map((t) => t.id)).toEqual([old.id])
      expect(await repos.tasks.findAll(USER_A, { subjectId: a.id, completed: true })).toEqual([]) // filtros combinados (AND)
      expect(await repos.tasks.findAll(USER_A, { subjectId: 'hola' })).toEqual([])
    })

    it('update cambia solo los campos enviados y refresca updatedAt', async () => {
      const subject = await repos.subjects.create(USER_A, newSubject('BD'))
      const task = await repos.tasks.create(
        USER_A,
        newTask(subject.id, { title: 'Viejo', dueDate: '2026-10-30', updatedAt: '2020-01-01T00:00:00.000Z' }),
      )

      const updated = await repos.tasks.update(USER_A, task.id, { title: 'Nuevo', completed: true })
      expect(updated).toMatchObject({ title: 'Nuevo', completed: true, dueDate: '2026-10-30', priority: 'medium' })
      expect(new Date(updated!.updatedAt).getTime()).toBeGreaterThan(new Date(task.updatedAt).getTime())

      // dueDate: null BORRA la fecha (distinto de no enviar el campo).
      expect((await repos.tasks.update(USER_A, task.id, { dueDate: null }))?.dueDate).toBeNull()
    })

    it('update/delete de una tarea inexistente o de un id no UUID → null / false', async () => {
      expect(await repos.tasks.update(USER_A, randomUUID(), { title: 'X' })).toBeNull()
      expect(await repos.tasks.update(USER_A, 'hola', { title: 'X' })).toBeNull()
      expect(await repos.tasks.delete(USER_A, randomUUID())).toBe(false)
      expect(await repos.tasks.findById(USER_A, 'hola')).toBeNull()
    })

    it('reassignSubject mueve todas las tareas de una materia y devuelve cuántas', async () => {
      const from = await repos.subjects.create(USER_A, newSubject('Origen'))
      const to = await repos.subjects.create(USER_A, newSubject('Destino'))
      await repos.tasks.create(USER_A, newTask(from.id))
      await repos.tasks.create(USER_A, newTask(from.id))
      await repos.tasks.create(USER_A, newTask(to.id))

      expect(await repos.tasks.reassignSubject(USER_A, from.id, to.id)).toBe(2)
      expect(await repos.tasks.findAll(USER_A, { subjectId: from.id })).toEqual([])
      expect(await repos.tasks.findAll(USER_A, { subjectId: to.id })).toHaveLength(3)
      expect(await repos.tasks.reassignSubject(USER_A, 'hola', to.id)).toBe(0)
    })
  })

  describe('API completa sobre PostgreSQL (supertest)', () => {
    it('flujo: crear materia → crear tarea → listar → completar → 409 al borrar materia → borrar tarea → borrar materia', async () => {
      const app = createApp(repos)

      const subject = (await request(app).post('/api/subjects').send({ name: 'Cálculo', color: 'amber' })).body
      expect(subject.id).toMatch(/^[0-9a-f-]{36}$/)

      const created = await request(app)
        .post('/api/tasks')
        .send({ title: 'Derivadas', subjectId: subject.id, priority: 'high', dueDate: '2026-11-01' })
      expect(created.status).toBe(201)
      expect(created.body).toMatchObject({ title: 'Derivadas', dueDate: '2026-11-01', completed: false })

      expect((await request(app).get(`/api/tasks?subjectId=${subject.id}`)).body).toHaveLength(1)
      expect((await request(app).patch(`/api/tasks/${created.body.id}/toggle`)).body.completed).toBe(true)

      expect((await request(app).delete(`/api/subjects/${subject.id}`)).status).toBe(409)
      expect((await request(app).delete(`/api/tasks/${created.body.id}`)).status).toBe(204)
      expect((await request(app).delete(`/api/subjects/${subject.id}`)).status).toBe(204)
    })

    it('ids inventados dan 404 (no 500) y materias repetidas dan 409', async () => {
      const app = createApp(repos)
      expect((await request(app).get('/api/tasks/hola')).status).toBe(404)
      expect((await request(app).get(`/api/tasks/${randomUUID()}`)).status).toBe(404)
      expect((await request(app).get('/api/subjects/hola')).status).toBe(404)

      await request(app).post('/api/subjects').send({ name: 'Redes' })
      expect((await request(app).post('/api/subjects').send({ name: 'redes' })).status).toBe(409)
    })

    it('aislamiento entre cuentas en PostgreSQL: B recibe 404 al pedir o modificar recursos de A', async () => {
      const appA = createApp(repos, { defaultUserId: USER_A })
      const appB = createApp(repos, { defaultUserId: USER_B })

      const subjectA = (await request(appA).post('/api/subjects').send({ name: 'Redes' })).body
      const taskA = (await request(appA).post('/api/tasks').send({ title: 'Tarea de A', subjectId: subjectA.id })).body

      expect((await request(appB).get('/api/subjects')).body).toEqual([])
      expect((await request(appB).get('/api/tasks')).body).toEqual([])
      expect((await request(appB).get(`/api/tasks/${taskA.id}`)).status).toBe(404)
      expect((await request(appB).put(`/api/tasks/${taskA.id}`).send({ title: 'X' })).status).toBe(404)
      expect((await request(appB).patch(`/api/tasks/${taskA.id}/toggle`)).status).toBe(404)
      expect((await request(appB).delete(`/api/tasks/${taskA.id}`)).status).toBe(404)
      expect((await request(appB).get(`/api/subjects/${subjectA.id}`)).status).toBe(404)
      expect((await request(appB).delete(`/api/subjects/${subjectA.id}`)).status).toBe(404)

      expect((await request(appB).post('/api/subjects').send({ name: 'Redes' })).status).toBe(201)
    })

    it('migración 003: asigna filas existentes a la cuenta por defecto sin perder datos y es idempotente', async () => {
      const migSchema = `mig_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      await admin.query(`CREATE SCHEMA ${migSchema}`)
      const migPool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${migSchema}` })
      try {
        await migPool.query(`
          CREATE TABLE subjects (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name TEXT NOT NULL CHECK (length(trim(name)) > 0),
            color TEXT NOT NULL DEFAULT 'blue',
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
          );
          CREATE UNIQUE INDEX subjects_name_unique ON subjects (lower(name));
          CREATE TABLE tasks (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title TEXT NOT NULL CHECK (length(trim(title)) > 0),
            description TEXT NOT NULL DEFAULT '',
            subject_id UUID REFERENCES subjects (id) ON DELETE RESTRICT,
            priority TEXT NOT NULL DEFAULT 'medium',
            due_date DATE,
            due_time TIME,
            completed BOOLEAN NOT NULL DEFAULT false,
            source TEXT NOT NULL DEFAULT 'manual',
            external_uid TEXT UNIQUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            archived_at TIMESTAMPTZ,
            confirmed_at TIMESTAMPTZ
          );
          CREATE TABLE dismissed_external_uids (
            external_uid TEXT PRIMARY KEY,
            dismissed_at TIMESTAMPTZ NOT NULL DEFAULT now()
          );
          INSERT INTO subjects (id, name, color) VALUES ('11111111-1111-4111-8111-111111111111', 'Web', 'blue');
          INSERT INTO tasks (id, title, subject_id) VALUES ('aaaaaaa1-0000-4000-8000-000000000001', 'Existente', '11111111-1111-4111-8111-111111111111');
          INSERT INTO dismissed_external_uids (external_uid) VALUES ('uid-1');
        `)

        const migrationSql = readFileSync(new URL('../../db/migrations/003_accounts_user_id.sql', import.meta.url), 'utf8')
        await migPool.query(migrationSql)
        // Segunda ejecución: debe ser idempotente.
        await migPool.query(migrationSql)

        const subjectsRes = await migPool.query('SELECT user_id, name FROM subjects')
        expect(subjectsRes.rows).toEqual([{ user_id: DEFAULT_ACCOUNT_ID, name: 'Web' }])

        const tasksRes = await migPool.query('SELECT user_id, title FROM tasks')
        expect(tasksRes.rows).toEqual([{ user_id: DEFAULT_ACCOUNT_ID, title: 'Existente' }])

        const dismissedRes = await migPool.query('SELECT user_id, external_uid FROM dismissed_external_uids')
        expect(dismissedRes.rows).toEqual([{ user_id: DEFAULT_ACCOUNT_ID, external_uid: 'uid-1' }])

        const settingsRes = await migPool.query('SELECT user_id FROM settings')
        expect(settingsRes.rows).toEqual([{ user_id: DEFAULT_ACCOUNT_ID }])
      } finally {
        await migPool.end()
        await admin.query(`DROP SCHEMA IF EXISTS ${migSchema} CASCADE`)
      }
    })
  })

  describe('v0.4 Revisión: copia de Moodle, elementos y migración 005', () => {
    it('create guarda la copia de Moodle y los campos nuevos; setMoodleSnapshot la cambia sin tocar updatedAt', async () => {
      const task = newTask(null, {
        title: 'Foro',
        source: 'moodle',
        externalUid: 'uid-1',
        linkedToMoodle: true,
        moodleUpdatedAt: '2026-11-01T12:00:00.000Z',
        externalUrl: 'https://aula.ejemplo.edu/mod/forum/view.php?id=1',
      })
      const fields = { title: 'Foro', description: '', dueDate: null, dueTime: null, subjectId: null }
      const created = await repos.tasks.create(USER_A, task, fields)
      expect(created).toMatchObject({
        linkedToMoodle: true,
        moodleUpdatedAt: '2026-11-01T12:00:00.000Z',
        externalUrl: 'https://aula.ejemplo.edu/mod/forum/view.php?id=1',
      })
      // La copia NO sale en la tarea.
      expect(created).not.toHaveProperty('moodleSnapshot')
      expect(await repos.tasks.findMoodleSnapshots(USER_A)).toEqual(new Map([[task.id, fields]]))
      expect((await repos.tasks.findMoodleSnapshots(USER_B)).size).toBe(0)

      await repos.tasks.setMoodleSnapshot(USER_A, task.id, { ...fields, title: 'Foro 2' })
      expect((await repos.tasks.findMoodleSnapshots(USER_A)).get(task.id)?.title).toBe('Foro 2')
      expect((await repos.tasks.findById(USER_A, task.id))?.updatedAt).toBe(created.updatedAt)
    })

    it('la BD impide una tarea manual vinculada a Moodle', async () => {
      await expect(repos.tasks.create(USER_A, newTask(null, { linkedToMoodle: true }))).rejects.toThrow()
    })

    it('PgReviewRepository: crea, lista abiertos, resuelve una sola vez y aísla por cuenta', async () => {
      const t1 = await repos.tasks.create(USER_A, newTask(null, { title: 'Uno' }))
      const t2 = await repos.tasks.create(USER_A, newTask(null, { title: 'Dos' }))
      const changes = [{ field: 'title' as const, before: 'Uno', after: 'Uno!' }]

      const missing = await repos.review.create(USER_A, { type: 'missing', taskId: t1.id, createdAt: '2026-11-01T10:00:00.000Z' })
      const dup = await repos.review.create(USER_A, {
        type: 'duplicate',
        taskId: t1.id,
        otherTaskId: t2.id,
        similarity: 91,
        createdAt: '2026-11-01T09:00:00.000Z',
      })
      const changed = await repos.review.create(USER_A, { type: 'changed', taskId: t2.id, changes })
      expect(changed.changes).toEqual(changes)

      // Más antiguos primero; el filtro por tipo funciona.
      expect((await repos.review.findOpen(USER_A)).map((i) => i.id)).toEqual([dup.id, missing.id, changed.id])
      expect((await repos.review.findOpen(USER_A, 'missing')).map((i) => i.id)).toEqual([missing.id])
      expect(await repos.review.findOpen(USER_B)).toEqual([])
      expect(await repos.review.findOpenTaskIds(USER_A, 'missing')).toEqual(new Set([t1.id]))

      // Otra cuenta no ve ni resuelve nada ajeno.
      expect(await repos.review.findById(USER_B, missing.id)).toBeNull()
      expect(await repos.review.resolve(USER_B, missing.id, 'keep', new Date().toISOString())).toBeNull()

      // Resolver una vez sí; dos veces no.
      expect((await repos.review.resolve(USER_A, missing.id, 'keep', '2026-11-02T00:00:00.000Z'))?.resolution).toBe('keep')
      expect(await repos.review.resolve(USER_A, missing.id, 'discard', '2026-11-02T00:00:01.000Z')).toBeNull()
      expect(await repos.review.hasResolved(USER_A, 'missing', t1.id, 'keep')).toBe(true)
      expect(await repos.review.hasResolved(USER_A, 'missing', t1.id, 'discard')).toBe(false)
      expect(await repos.review.findOpenTaskIds(USER_A, 'missing')).toEqual(new Set())

      // patch cambia solo lo pedido.
      const patched = await repos.review.patch(USER_A, changed.id, { changes: [{ field: 'title', before: 'Uno', after: 'Uno!!' }] })
      expect(patched?.changes?.[0].after).toBe('Uno!!')
      expect(await repos.review.findOpenFor(USER_A, 'changed', { taskId: t2.id })).toMatchObject({ id: changed.id })
    })

    it('ids que no son UUID se tratan como «no existe» (sin error 500 de la BD)', async () => {
      expect(await repos.review.findById(USER_A, 'no-es-uuid')).toBeNull()
      expect(await repos.review.resolve(USER_A, 'no-es-uuid', 'keep', new Date().toISOString())).toBeNull()
      expect(await repos.review.findOpenFor(USER_A, 'missing', { taskId: 'no-es-uuid' })).toBeNull()
    })

    it('borrar la tarea borra en cascada sus elementos de Revisión', async () => {
      const task = await repos.tasks.create(USER_A, newTask(null))
      await repos.review.create(USER_A, { type: 'missing', taskId: task.id })
      await repos.tasks.delete(USER_A, task.id)
      expect(await repos.review.findOpen(USER_A)).toEqual([])
    })

    it('materias: guarda y devuelve moodleCourseCode; el código es único por cuenta (sin distinguir mayúsculas) y se puede adoptar después', async () => {
      const a = await repos.subjects.create(USER_A, newSubject('Redes', 'blue', '0311_A'))
      expect(a.moodleCourseCode).toBe('0311_A')
      await expect(repos.subjects.create(USER_A, newSubject('Otra', 'blue', '0311_a'))).rejects.toThrow()
      // Otra cuenta sí puede usar el mismo código.
      expect((await repos.subjects.create(USER_B, newSubject('Redes', 'blue', '0311_A'))).moodleCourseCode).toBe('0311_A')

      const plain = await repos.subjects.create(USER_A, newSubject('Sin código'))
      expect(plain.moodleCourseCode).toBeNull()
      // Editar nombre NO toca el código; adoptarlo lo cambia.
      expect((await repos.subjects.update(USER_A, plain.id, { name: 'Con otro nombre' }))?.moodleCourseCode).toBeNull()
      expect((await repos.subjects.update(USER_A, plain.id, { moodleCourseCode: 'NUEVO-1' }))?.moodleCourseCode).toBe('NUEVO-1')
      expect((await repos.subjects.update(USER_A, plain.id, { name: 'Y otro más' }))?.moodleCourseCode).toBe('NUEVO-1')
    })

    it('PgCourseRepository: upsert reemplaza por código sin distinguir mayúsculas, aísla por cuenta y se vacía al borrar la materia', async () => {
      const s = await repos.subjects.create(USER_A, newSubject('Web'))
      expect(await repos.courses.upsert(USER_A, { code: 'Curso-1', subjectId: s.id, policy: 'assign' })).toEqual({
        code: 'Curso-1',
        subjectId: s.id,
        policy: 'assign',
      })
      await repos.courses.upsert(USER_A, { code: ' curso-1 ', subjectId: null, policy: 'recreate' })
      expect(await repos.courses.findAll(USER_A)).toEqual([{ code: 'curso-1', subjectId: null, policy: 'recreate' }])
      expect(await repos.courses.find(USER_A, 'CURSO-1')).toMatchObject({ policy: 'recreate' })
      expect(await repos.courses.findAll(USER_B)).toEqual([])
      expect(await repos.courses.find(USER_B, 'curso-1')).toBeNull()

      await repos.courses.upsert(USER_A, { code: 'otro', subjectId: s.id, policy: 'assign' })
      await repos.subjects.delete(USER_A, s.id) // ON DELETE SET NULL
      expect((await repos.courses.find(USER_A, 'otro'))?.subjectId).toBeNull()
    })

    it('fusionar o desasignar una materia actualiza también la copia de Moodle de sus tareas', async () => {
      const from = await repos.subjects.create(USER_A, newSubject('Origen'))
      const into = await repos.subjects.create(USER_A, newSubject('Destino'))
      const fields = (subjectId: string | null) => ({ title: 'T', description: '', dueDate: null, dueTime: null, subjectId })
      const t1 = await repos.tasks.create(USER_A, newTask(from.id, { title: 'T', source: 'moodle', externalUid: 'u1', linkedToMoodle: true }), fields(from.id))
      const t2 = await repos.tasks.create(USER_A, newTask(from.id, { title: 'T', source: 'moodle', externalUid: 'u2', linkedToMoodle: true }), fields(from.id))

      await repos.tasks.reassignSubject(USER_A, from.id, into.id)
      let snaps = await repos.tasks.findMoodleSnapshots(USER_A)
      expect(snaps.get(t1.id)?.subjectId).toBe(into.id)
      expect(snaps.get(t2.id)?.subjectId).toBe(into.id)

      await repos.tasks.unassignSubject(USER_A, into.id)
      snaps = await repos.tasks.findMoodleSnapshots(USER_A)
      expect(snaps.get(t1.id)?.subjectId).toBeNull()
    })

    it('migración 008 (CP-011): las ya completadas reciben la hora de la migración, el contador arranca con ellas y es idempotente', async () => {
      const old = await repos.tasks.create(USER_A, newTask(null, { title: 'Hecha antes' }))
      const pending = await repos.tasks.create(USER_A, newTask(null, { title: 'Pendiente' }))
      // Estado ANTIGUO: completada sin completed_at y sin contador (sin los triggers de la 008).
      await pool.query('ALTER TABLE tasks DISABLE TRIGGER USER')
      await pool.query('UPDATE tasks SET completed = true, completed_at = NULL WHERE id = $1', [old.id])
      await pool.query('DELETE FROM account_stats')
      await pool.query('ALTER TABLE tasks ENABLE TRIGGER USER')

      const sql = readFileSync(new URL('../../db/migrations/008_reminders_and_completion.sql', import.meta.url), 'utf8')
      const before = Date.now()
      await pool.query(sql)
      await pool.query(sql) // segunda vez: nada cambia
      const after = Date.now()

      const done = await repos.tasks.findById(USER_A, old.id)
      const stamped = new Date(done!.completedAt!).getTime()
      expect(stamped).toBeGreaterThanOrEqual(before - 2000)
      expect(stamped).toBeLessThanOrEqual(after + 2000)
      expect((await repos.tasks.findById(USER_A, pending.id))!.completedAt).toBeNull()
      expect(await repos.stats.getCompletedTotal(USER_A)).toBe(1)
      expect((await pool.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n).toBe(2) // no se perdió nada
    })

    it('los triggers de la 008: completed_at se rellena solo y se limpia al desmarcar', async () => {
      const t = await repos.tasks.create(USER_A, newTask(null))
      await pool.query('UPDATE tasks SET completed = true WHERE id = $1', [t.id])
      expect((await repos.tasks.findById(USER_A, t.id))!.completedAt).not.toBeNull()
      await pool.query('UPDATE tasks SET completed = false WHERE id = $1', [t.id])
      expect((await repos.tasks.findById(USER_A, t.id))!.completedAt).toBeNull()
      expect(await repos.stats.getCompletedTotal(USER_A)).toBe(0)
    })

    it('reminders y reminder_at se guardan y se leen (enteros e instante UTC)', async () => {
      const t = await repos.tasks.create(USER_A, newTask(null, { reminders: [60, 1440], reminderAt: '2026-12-20T01:00:00.000Z' }))
      const read = await repos.tasks.findById(USER_A, t.id)
      expect(read!.reminders).toEqual([60, 1440])
      expect(read!.reminderAt).toBe('2026-12-20T01:00:00.000Z')
      const cleared = await repos.tasks.update(USER_A, t.id, { reminders: null, reminderAt: null })
      expect(cleared!.reminders).toBeNull()
      expect(cleared!.reminderAt).toBeNull()
      const empty = await repos.tasks.update(USER_A, t.id, { reminders: [] })
      expect(empty!.reminders).toEqual([])
    })

    it('migración 007 (CP-006): convierte las tareas archivadas en avisos «ya no está», sin perder ni cambiar nada, y es idempotente', async () => {
      const t1 = await repos.tasks.create(
        USER_A,
        newTask(null, { title: 'Archivada A', source: 'moodle', externalUid: 'a', linkedToMoodle: true }),
      )
      const t2 = await repos.tasks.create(
        USER_B,
        newTask(null, { title: 'Archivada B', source: 'moodle', externalUid: 'b', linkedToMoodle: true }),
      )
      const normal = await repos.tasks.create(USER_A, newTask(null, { title: 'Normal', source: 'moodle', externalUid: 'c', linkedToMoodle: true }))
      const already = await repos.tasks.create(
        USER_A,
        newTask(null, { title: 'Ya con aviso', source: 'moodle', externalUid: 'd', linkedToMoodle: true }),
      )
      await repos.review.create(USER_A, { type: 'missing', taskId: already.id })
      // Estado ANTIGUO (v0.2): la columna `archived_at` sigue en la BD aunque la API ya no la use.
      for (const [id, at] of [[t1.id, '2026-10-30T10:00:00.000Z'], [t2.id, '2026-10-31T11:00:00.000Z'], [already.id, '2026-10-29T09:00:00.000Z']]) {
        await pool.query('UPDATE tasks SET archived_at = $1 WHERE id = $2', [at, id])
      }

      const sql = readFileSync(new URL('../../db/migrations/007_archive_to_review.sql', import.meta.url), 'utf8')
      await pool.query(sql)
      await pool.query(sql) // segunda vez: nada nuevo

      // Ninguna sigue «archivada» y ninguna se perdió ni cambió de título.
      expect((await pool.query('SELECT count(*)::int AS n FROM tasks WHERE archived_at IS NOT NULL')).rows[0].n).toBe(0)
      expect((await pool.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n).toBe(4)
      expect((await repos.tasks.findById(USER_A, t1.id))?.title).toBe('Archivada A')

      // Cada archivada tiene EXACTAMENTE un aviso abierto, con la fecha en que se archivó y en su cuenta.
      const a = await repos.review.findOpen(USER_A, 'missing')
      expect(a.map((i) => i.taskId).sort()).toEqual([t1.id, already.id].sort())
      expect(a.find((i) => i.taskId === t1.id)?.createdAt).toBe('2026-10-30T10:00:00.000Z')
      const b = await repos.review.findOpen(USER_B, 'missing')
      expect(b.map((i) => i.taskId)).toEqual([t2.id])
      expect(await repos.review.findOpenTaskIds(USER_A, 'missing')).not.toContain(normal.id)
    })

    it('migración 006: añade la columna y la tabla de cursos, y es idempotente', async () => {
      const migSchema = `mig_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      await admin.query(`CREATE SCHEMA ${migSchema}`)
      const migPool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${migSchema}` })
      try {
        await migPool.query(`
          CREATE TABLE users (id UUID PRIMARY KEY);
          CREATE TABLE subjects (id UUID PRIMARY KEY, user_id UUID, name TEXT);
          INSERT INTO subjects (id, name) VALUES ('11111111-1111-4111-8111-111111111111', 'Previa');
        `)
        const sql = readFileSync(new URL('../../db/migrations/006_moodle_courses.sql', import.meta.url), 'utf8')
        await migPool.query(sql)
        await migPool.query(sql)
        expect((await migPool.query('SELECT name, moodle_course_code FROM subjects')).rows).toEqual([
          { name: 'Previa', moodle_course_code: null },
        ])
        expect((await migPool.query('SELECT count(*)::int AS n FROM moodle_courses')).rows[0].n).toBe(0)
      } finally {
        await migPool.end()
        await admin.query(`DROP SCHEMA IF EXISTS ${migSchema} CASCADE`)
      }
    })

    it('migración 005: vincula las importadas SOLO la primera vez y es idempotente', async () => {
      const migSchema = `mig_${randomUUID().replaceAll('-', '').slice(0, 12)}`
      await admin.query(`CREATE SCHEMA ${migSchema}`)
      const migPool = new Pool({ connectionString: TEST_DB_URL, options: `-c search_path=${migSchema}` })
      try {
        await migPool.query(`
          CREATE TABLE users (id UUID PRIMARY KEY);
          CREATE TABLE subjects (id UUID PRIMARY KEY);
          CREATE TABLE tasks (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title TEXT NOT NULL,
            source TEXT NOT NULL DEFAULT 'manual',
            external_uid TEXT
          );
          INSERT INTO tasks (id, title, source, external_uid) VALUES
            ('aaaaaaa1-0000-4000-8000-000000000001', 'Manual', 'manual', NULL),
            ('aaaaaaa2-0000-4000-8000-000000000002', 'Importada', 'moodle', 'uid-1');
        `)
        const sql = readFileSync(new URL('../../db/migrations/005_review_v04.sql', import.meta.url), 'utf8')
        await migPool.query(sql)

        const first = await migPool.query('SELECT title, linked_to_moodle FROM tasks ORDER BY title')
        expect(first.rows).toEqual([
          { title: 'Importada', linked_to_moodle: true },
          { title: 'Manual', linked_to_moodle: false },
        ])

        // El estudiante «Conserva» la importada; volver a correr la migración no la re-vincula.
        await migPool.query("UPDATE tasks SET linked_to_moodle = false WHERE title = 'Importada'")
        await migPool.query(sql)
        const second = await migPool.query("SELECT linked_to_moodle FROM tasks WHERE title = 'Importada'")
        expect(second.rows).toEqual([{ linked_to_moodle: false }])
      } finally {
        await migPool.end()
        await admin.query(`DROP SCHEMA IF EXISTS ${migSchema} CASCADE`)
      }
    })
  })

  describe('PgSettingsRepository y PgMoodleConnectionRepository', () => {
    it('PgSettingsRepository guarda ajustes por cuenta, respeta CHECK y aísla cuentas', async () => {
      const def = await repos.settings.getByUserId(USER_A)
      expect(def.timezone).toBe('America/Guayaquil')

      const updated = await repos.settings.upsert(USER_A, {
        missingTaskMode: 'autoDelete',
        autoDeleteDays: 5,
        reminderDelivery: { mode: 'window', from: '09:00', to: '19:00' },
        reminderOffsets: [120, 30],
      })
      expect(updated.autoDeleteDays).toBe(5)
      expect(updated.reminderDelivery).toEqual({ mode: 'window', from: '09:00', to: '19:00' })

      // USER_B mantiene los valores por defecto.
      expect((await repos.settings.getByUserId(USER_B)).missingTaskMode).toBe('keep')

      // El CHECK de PostgreSQL impide auto_delete_days < 3.
      await expect(
        repos.settings.upsert(USER_A, { missingTaskMode: 'autoDelete', autoDeleteDays: 2 }),
      ).rejects.toThrow()

      // Regresión (auditoría A-01): la restricción de TABLA, que antes chocaba de
      // nombre con la de columna y rompía schema.sql en una BD vacía, sigue
      // exigiendo días cuando el modo es 'autoDelete'.
      await expect(
        repos.settings.upsert(USER_A, { missingTaskMode: 'autoDelete', autoDeleteDays: null }),
      ).rejects.toThrow(/settings_auto_delete_requires_days/)
    })

    it('PgMoodleConnectionRepository guarda URL cifrada, registra sync/error, borra y aísla cuentas', async () => {
      expect(await repos.moodleConnections.findByUserId(USER_A)).toBeNull()

      await repos.moodleConnections.saveConnection(USER_A, 'v1:iv:tag:cipher', 'aulavirtual.ug.edu.ec')
      expect(await repos.moodleConnections.findByUserId(USER_A)).toMatchObject({
        encryptedUrl: 'v1:iv:tag:cipher',
        domain: 'aulavirtual.ug.edu.ec',
      })
      expect(await repos.moodleConnections.findByUserId(USER_B)).toBeNull()

      await repos.moodleConnections.recordSyncSuccess(USER_A, '2026-12-12T20:00:00.000Z', 10, {
        processed: 10,
        created: 2,
        updated: 1,
        skipped: 7,
        dismissed: 0,
        incomplete: 0,
        subjectsCreated: 1,
      })
      expect((await repos.moodleConnections.findByUserId(USER_A))?.lastSyncEvents).toBe(10)

      await repos.moodleConnections.recordSyncError(USER_A, {
        message: 'Timeout',
        at: '2026-12-12T21:00:00.000Z',
      })
      expect((await repos.moodleConnections.findByUserId(USER_A))?.lastError?.message).toBe('Timeout')

      await repos.moodleConnections.deleteConnection(USER_A)
      expect(await repos.moodleConnections.findByUserId(USER_A)).toBeNull()
    })

    it('runMigrations aplica las migraciones idempotentemente', async () => {
      const firstRun = await runMigrations(pool)
      expect(firstRun).toEqual([
        '001_moodle_sync_archive.sql',
        '002_tasks_optional_subject_and_time.sql',
        '003_accounts_user_id.sql',
        '004_moodle_connections.sql',
        '005_review_v04.sql',
        '006_moodle_courses.sql',
        '007_archive_to_review.sql',
        '008_reminders_and_completion.sql',
        '009_task_changes.sql',
      ])
      expect(await runMigrations(pool)).toEqual([])
    })
  })
})
