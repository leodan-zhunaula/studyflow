// =============================================================================
// taskChange.repository.test.ts — «Mis cambios»: reglas puras y repositorio (memoria y PostgreSQL)
// =============================================================================
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Repositories } from './repositories/index.js'
import { buildMineRows, buildOverrideRows, changedFields, fieldValuesOf, MAX_VERSIONS_PER_TASK, planRevert, versionsToDrop, type FieldValues } from './services/taskChange.rules.js'
import { createTestBackends, USER_A, USER_B } from './testing/backends.js'
import type { Task, TaskChange } from './types/index.js'

const base: FieldValues = { title: 'Entrega 1', description: 'Texto', dueDate: '2026-12-20', dueTime: '23:59', subjectId: 's1' }

describe('reglas puras de «Mis cambios»', () => {
  it('fieldValuesOf toma solo los cinco campos', () => {
    const task = { title: 'a', description: 'b', dueDate: null, dueTime: null, subjectId: null, priority: 'low' } as unknown as Task
    expect(fieldValuesOf(task)).toEqual({ title: 'a', description: 'b', dueDate: null, dueTime: null, subjectId: null })
  })
  it('changedFields: solo los que cambian, en el orden del contrato', () => {
    expect(changedFields(base, { ...base, dueTime: '20:00', title: 'Otro' })).toEqual(['title', 'dueTime'])
    expect(changedFields(base, base)).toEqual([])
  })
  it('buildMineRows: moodleValue sale de la copia de Moodle si existe', () => {
    const after = { ...base, dueTime: '20:00' }
    expect(buildMineRows(base, after, { ...base, dueTime: '22:00' })).toEqual([{ field: 'dueTime', moodleValue: '22:00', myValue: '20:00' }])
    expect(buildMineRows(base, after, null)).toEqual([{ field: 'dueTime', moodleValue: '23:59', myValue: '20:00' }]) // sin copia: lo que había
  })
  it('buildOverrideRows: guarda la versión del estudiante junto a la de Moodle', () => {
    expect(buildOverrideRows({ ...base, description: 'mía' }, { ...base, description: 'de Moodle' })).toEqual([{ field: 'description', moodleValue: 'de Moodle', myValue: 'mía' }])
  })
  it('versionsToDrop conserva las 10 más nuevas', () => {
    const ids = Array.from({ length: 12 }, (_, i) => `v${i}`) // v0 = la más nueva
    expect(versionsToDrop(ids)).toEqual(['v10', 'v11'])
    expect(versionsToDrop(ids.slice(0, 10))).toEqual([])
  })
  describe('planRevert', () => {
    const change = (field: TaskChange['field'], myValue: string | null, versionId = 'v'): TaskChange => ({ id: randomUUID(), versionId, kind: 'mine', field, moodleValue: null, myValue, changedAt: '2026-12-17T10:00:00.000Z' })
    it('restaura los campos cuyo último valor mío ya no es el actual', () => {
      const current = { ...base, dueTime: '22:00', description: 'de Moodle' }
      expect(planRevert([change('dueTime', '20:00'), change('description', 'mía')], current)).toEqual({ dueTime: '20:00', description: 'mía' })
    })
    it('no toca los campos sin cambios locales ni los que ya valen lo mío', () => {
      expect(planRevert([change('dueTime', '23:59')], base)).toEqual({})
      expect(planRevert([], base)).toEqual({})
    })
    it('de varias versiones del mismo campo manda la MÁS RECIENTE (viene primero)', () => {
      expect(planRevert([change('title', 'nueva', 'v2'), change('title', 'vieja', 'v1')], base)).toEqual({ title: 'nueva' })
    })
    it('restaurar a null cuenta (quitar la hora)', () => {
      expect(planRevert([change('dueTime', null)], base)).toEqual({ dueTime: null })
    })
  })
})

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`repositorio de cambios (${backend.name})`, () => {
    let repos: Repositories
    let taskId: string
    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
      const now = '2026-12-17T10:00:00.000Z'
      taskId = randomUUID()
      await repos.tasks.create(USER_A, {
        id: taskId, title: 'T', description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'moodle',
        externalUid: `uid-${taskId}`, confirmedAt: null, reminders: null, reminderAt: null, completedAt: null, linkedToMoodle: true, moodleUpdatedAt: now, externalUrl: null, createdAt: now, updatedAt: now,
      })
    })
    const rows = (i: number) => [{ field: 'title' as const, moodleValue: 'M', myValue: `mi-${i}` }]

    it('guarda una versión con varias filas y las devuelve con lo más reciente primero', async () => {
      const v = await repos.taskChanges.addVersion(USER_A, taskId, 'mine', [{ field: 'dueDate', moodleValue: '2026-12-20', myValue: '2026-12-21' }, { field: 'dueTime', moodleValue: null, myValue: '08:00' }], '2026-12-17T10:00:00.000Z', 10)
      expect(v).toBeTruthy()
      await repos.taskChanges.addVersion(USER_A, taskId, 'moodleOverride', rows(2), '2026-12-17T11:00:00.000Z', 10)
      const list = await repos.taskChanges.findByTask(USER_A, taskId)
      expect(list).toHaveLength(3)
      expect(list[0]).toMatchObject({ kind: 'moodleOverride', field: 'title', myValue: 'mi-2', changedAt: '2026-12-17T11:00:00.000Z' })
      expect(new Set(list.slice(1).map((c) => c.versionId)).size).toBe(1) // las dos filas comparten versión
      expect(list[1].versionId).toBe(v)
    })

    it('sin filas no crea versión', async () => {
      expect(await repos.taskChanges.addVersion(USER_A, taskId, 'mine', [], '2026-12-17T10:00:00.000Z', 10)).toBeNull()
      expect(await repos.taskChanges.findByTask(USER_A, taskId)).toEqual([])
    })

    it(`conserva solo las ${MAX_VERSIONS_PER_TASK} versiones más recientes`, async () => {
      for (let i = 1; i <= 12; i++) await repos.taskChanges.addVersion(USER_A, taskId, 'mine', rows(i), '2026-12-17T10:00:00.000Z', MAX_VERSIONS_PER_TASK)
      const list = await repos.taskChanges.findByTask(USER_A, taskId)
      expect(list).toHaveLength(10)
      expect(list.map((c) => c.myValue)).toEqual(Array.from({ length: 10 }, (_, i) => `mi-${12 - i}`))
    })

    it('findTaskIdsWithChanges es por cuenta', async () => {
      await repos.taskChanges.addVersion(USER_A, taskId, 'mine', rows(1), '2026-12-17T10:00:00.000Z', 10)
      expect([...(await repos.taskChanges.findTaskIdsWithChanges(USER_A))]).toEqual([taskId])
      expect((await repos.taskChanges.findTaskIdsWithChanges(USER_B)).size).toBe(0)
      expect(await repos.taskChanges.findByTask(USER_B, taskId)).toEqual([])
    })

    it('removeForTask borra solo el historial de esa tarea y de esa cuenta', async () => {
      await repos.taskChanges.addVersion(USER_A, taskId, 'mine', rows(1), '2026-12-17T10:00:00.000Z', 10)
      await repos.taskChanges.removeForTask(USER_B, taskId) // otra cuenta: no hace nada
      expect(await repos.taskChanges.findByTask(USER_A, taskId)).toHaveLength(1)
      await repos.taskChanges.removeForTask(USER_A, taskId)
      expect(await repos.taskChanges.findByTask(USER_A, taskId)).toEqual([])
    })

    it('el historial acompaña a la tarea: al borrarla desaparece (cascada en PostgreSQL)', async () => {
      await repos.taskChanges.addVersion(USER_A, taskId, 'mine', rows(1), '2026-12-17T10:00:00.000Z', 10)
      await repos.tasks.delete(USER_A, taskId)
      // En memoria lo borra el servicio; en PostgreSQL, ON DELETE CASCADE. Aquí solo se comprueba PostgreSQL.
      if (backend.name === 'PostgreSQL') expect(await repos.taskChanges.findByTask(USER_A, taskId)).toEqual([])
    })
  })
}
