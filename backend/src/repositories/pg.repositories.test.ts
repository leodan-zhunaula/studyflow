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
import { ConflictError } from '../errors/AppError.js'
import { createPgRepositories, type Repositories } from './index.js'
import type { Subject, Task } from '../types/index.js'

const TEST_DB_URL = process.env.TEST_DATABASE_URL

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
    await pool.query('TRUNCATE tasks, subjects, dismissed_external_uids CASCADE')
  })

  const newSubject = (name: string, color: Subject['color'] = 'blue'): Subject => ({ id: randomUUID(), name, color })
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
      archivedAt: null,
      confirmedAt: null,
      createdAt: now,
      updatedAt: now,
      ...over,
    }
  }

  describe('PgSubjectRepository', () => {
    it('crea, lee, lista, actualiza y borra', async () => {
      const created = await repos.subjects.create(newSubject('Redes', 'rose'))
      expect(await repos.subjects.findById(created.id)).toEqual(created)
      expect(await repos.subjects.findAll()).toEqual([created])

      const updated = await repos.subjects.update(created.id, { name: 'Redes II' })
      expect(updated).toEqual({ ...created, name: 'Redes II' }) // el color se conserva

      expect(await repos.subjects.delete(created.id)).toBe(true)
      expect(await repos.subjects.findById(created.id)).toBeNull()
      expect(await repos.subjects.delete(created.id)).toBe(false)
    })

    it('un id que no es UUID significa "no existe", no un error 500', async () => {
      expect(await repos.subjects.findById('hola')).toBeNull()
      expect(await repos.subjects.update('hola', { name: 'X' })).toBeNull()
      expect(await repos.subjects.delete('hola')).toBe(false)
    })

    it('nombre repetido sin distinguir mayúsculas → ConflictError (índice único)', async () => {
      await repos.subjects.create(newSubject('Redes'))
      await expect(repos.subjects.create(newSubject('REDES'))).rejects.toBeInstanceOf(ConflictError)
    })

    it('borrar una materia con tareas → ConflictError (ON DELETE RESTRICT)', async () => {
      const subject = await repos.subjects.create(newSubject('Web'))
      await repos.tasks.create(newTask(subject.id))
      await expect(repos.subjects.delete(subject.id)).rejects.toBeInstanceOf(ConflictError)
    })

    it('un nombre con comillas o SQL se guarda tal cual (consultas parametrizadas)', async () => {
      const name = `'); DROP TABLE tasks; --`
      const created = await repos.subjects.create(newSubject(name))
      expect((await repos.subjects.findById(created.id))?.name).toBe(name)
      await expect(pool.query('SELECT 1 FROM tasks')).resolves.toBeTruthy() // la tabla sigue ahí
    })
  })

  describe('PgTaskRepository', () => {
    it('crea y lee con la forma que espera el frontend (camelCase, dueDate texto, fechas ISO)', async () => {
      const subject = await repos.subjects.create(newSubject('BD'))
      const task = newTask(subject.id, { title: 'SQL', description: 'JOIN', priority: 'high', dueDate: '2026-10-30' })
      const created = await repos.tasks.create(task)

      expect(created).toEqual(task)
      expect(created.dueDate).toBe('2026-10-30') // texto, sin desplazarse un día por la zona horaria
      expect(await repos.tasks.findById(task.id)).toEqual(task)
    })

    it('v0.4: la hora vuelve como HH:MM y una tarea puede no tener materia', async () => {
      const task = newTask(null, { dueDate: '2026-11-20', dueTime: '09:05' })
      expect(await repos.tasks.create(task)).toEqual(task)
      expect((await repos.tasks.update(task.id, { dueTime: null }))?.dueTime).toBeNull()
    })

    it('v0.4: el CHECK impide guardar una hora sin fecha', async () => {
      await expect(repos.tasks.create(newTask(null, { dueTime: '10:00' }))).rejects.toThrow()
    })

    it('v0.4: filtro «Sin materia» (IS NULL) y unassignSubject', async () => {
      const subject = await repos.subjects.create(newSubject('Web'))
      const loose = await repos.tasks.create(newTask(null))
      const linked = await repos.tasks.create(newTask(subject.id))
      expect((await repos.tasks.findAll({ subjectId: null })).map((t) => t.id)).toEqual([loose.id])

      expect(await repos.tasks.unassignSubject(subject.id)).toBe(1)
      expect((await repos.tasks.findById(linked.id))?.subjectId).toBeNull()
      // Ya sin tareas, ON DELETE RESTRICT deja borrar la materia.
      expect(await repos.subjects.delete(subject.id)).toBe(true)
    })

    it('dueDate null se conserva como null', async () => {
      const subject = await repos.subjects.create(newSubject('BD'))
      const created = await repos.tasks.create(newTask(subject.id))
      expect(created.dueDate).toBeNull()
    })

    it('findAll ordena por creación descendente y filtra por materia, estado y prioridad', async () => {
      const a = await repos.subjects.create(newSubject('A'))
      const b = await repos.subjects.create(newSubject('B'))
      const old = await repos.tasks.create(newTask(a.id, { createdAt: '2026-10-01T10:00:00.000Z', priority: 'low' }))
      const recent = await repos.tasks.create(
        newTask(b.id, { createdAt: '2026-10-05T10:00:00.000Z', priority: 'high', completed: true }),
      )

      expect((await repos.tasks.findAll()).map((t) => t.id)).toEqual([recent.id, old.id])
      expect((await repos.tasks.findAll({ subjectId: a.id })).map((t) => t.id)).toEqual([old.id])
      expect((await repos.tasks.findAll({ completed: true })).map((t) => t.id)).toEqual([recent.id])
      expect((await repos.tasks.findAll({ priority: 'low' })).map((t) => t.id)).toEqual([old.id])
      expect(await repos.tasks.findAll({ subjectId: a.id, completed: true })).toEqual([]) // filtros combinados (AND)
      expect(await repos.tasks.findAll({ subjectId: 'hola' })).toEqual([])
    })

    it('update cambia solo los campos enviados y refresca updatedAt', async () => {
      const subject = await repos.subjects.create(newSubject('BD'))
      const task = await repos.tasks.create(
        newTask(subject.id, { title: 'Viejo', dueDate: '2026-10-30', updatedAt: '2020-01-01T00:00:00.000Z' }),
      )

      const updated = await repos.tasks.update(task.id, { title: 'Nuevo', completed: true })
      expect(updated).toMatchObject({ title: 'Nuevo', completed: true, dueDate: '2026-10-30', priority: 'medium' })
      expect(new Date(updated!.updatedAt).getTime()).toBeGreaterThan(new Date(task.updatedAt).getTime())

      // dueDate: null BORRA la fecha (distinto de no enviar el campo).
      expect((await repos.tasks.update(task.id, { dueDate: null }))?.dueDate).toBeNull()
    })

    it('update/delete de una tarea inexistente o de un id no UUID → null / false', async () => {
      expect(await repos.tasks.update(randomUUID(), { title: 'X' })).toBeNull()
      expect(await repos.tasks.update('hola', { title: 'X' })).toBeNull()
      expect(await repos.tasks.delete(randomUUID())).toBe(false)
      expect(await repos.tasks.findById('hola')).toBeNull()
    })

    it('reassignSubject mueve todas las tareas de una materia y devuelve cuántas', async () => {
      const from = await repos.subjects.create(newSubject('Origen'))
      const to = await repos.subjects.create(newSubject('Destino'))
      await repos.tasks.create(newTask(from.id))
      await repos.tasks.create(newTask(from.id))
      await repos.tasks.create(newTask(to.id))

      expect(await repos.tasks.reassignSubject(from.id, to.id)).toBe(2)
      expect(await repos.tasks.findAll({ subjectId: from.id })).toEqual([])
      expect(await repos.tasks.findAll({ subjectId: to.id })).toHaveLength(3)
      expect(await repos.tasks.reassignSubject('hola', to.id)).toBe(0)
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
  })
})
