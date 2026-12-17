// =============================================================================
// completion.repository.test.ts — Contador histórico y borrado de completadas (CP-011), repositorios
// =============================================================================
// Caja blanca de la capa de datos, con memoria y PostgreSQL real:
//   - completedTotal sube al completar, baja SOLO al desmarcar, y NO baja al borrar ni al purgar.
//   - purgeCompletedBefore borra las completadas anteriores al corte, de todas las cuentas, con
//     lápida para las de Moodle, sin tocar pendientes ni recientes.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Repositories } from './repositories/index.js'
import { createTestBackends, USER_A, USER_B } from './testing/backends.js'
import type { Task } from './types/index.js'

const T0 = '2026-12-17T10:00:00.000Z'

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`completadas: contador y purga (${backend.name})`, () => {
    let repos: Repositories
    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
    })

    const newTask = (over: Partial<Task> = {}): Task => ({
      id: randomUUID(),
      title: 'Tarea',
      description: '',
      subjectId: null,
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
      createdAt: T0,
      updatedAt: T0,
      ...over,
    })
    const total = (userId = USER_A) => repos.stats.getCompletedTotal(userId)

    it('sube al completar, baja SOLO al desmarcar y marcar otra vez la misma no suma dos veces', async () => {
      const t = await repos.tasks.create(USER_A, newTask())
      expect(await total()).toBe(0)
      await repos.tasks.update(USER_A, t.id, { completed: true, completedAt: T0 })
      expect(await total()).toBe(1)
      await repos.tasks.update(USER_A, t.id, { completed: true }) // ya estaba completada
      expect(await total()).toBe(1)
      await repos.tasks.update(USER_A, t.id, { completed: false, completedAt: null })
      expect(await total()).toBe(0)
      await repos.tasks.update(USER_A, t.id, { completed: false })
      expect(await total()).toBe(0) // nunca baja de 0
    })

    it('borrar una completada a mano NO baja el contador', async () => {
      const t = await repos.tasks.create(USER_A, newTask())
      await repos.tasks.update(USER_A, t.id, { completed: true, completedAt: T0 })
      expect(await repos.tasks.delete(USER_A, t.id)).toBe(true)
      expect(await total()).toBe(1)
    })

    it('el contador es por cuenta', async () => {
      const a = await repos.tasks.create(USER_A, newTask())
      await repos.tasks.update(USER_A, a.id, { completed: true, completedAt: T0 })
      expect(await total(USER_A)).toBe(1)
      expect(await total(USER_B)).toBe(0)
    })

    it('completedAt se guarda y se devuelve en ISO; al desmarcar vuelve a null', async () => {
      const t = await repos.tasks.create(USER_A, newTask())
      const done = await repos.tasks.update(USER_A, t.id, { completed: true, completedAt: T0 })
      expect(done?.completedAt).toBe(T0)
      const undone = await repos.tasks.update(USER_A, t.id, { completed: false, completedAt: null })
      expect(undone?.completedAt).toBeNull()
    })

    describe('purgeCompletedBefore', () => {
      const cutoff = new Date('2026-12-16T12:00:00.000Z')
      const complete = async (userId: string, at: string, over: Partial<Task> = {}) => {
        const t = await repos.tasks.create(userId, newTask(over))
        return (await repos.tasks.update(userId, t.id, { completed: true, completedAt: at }))!
      }

      it('borra solo las completadas ANTERIORES al corte (el borde exacto se queda)', async () => {
        const old = await complete(USER_A, '2026-12-16T11:59:59.999Z')
        const exact = await complete(USER_A, '2026-12-16T12:00:00.000Z')
        const recent = await complete(USER_A, '2026-12-17T09:00:00.000Z')
        const pending = await repos.tasks.create(USER_A, newTask({ title: 'Pendiente' }))
        const purged = await repos.tasks.purgeCompletedBefore(cutoff)
        expect(purged.map((p) => p.id)).toEqual([old.id])
        expect(await repos.tasks.findById(USER_A, old.id)).toBeNull()
        for (const keep of [exact, recent, pending]) expect(await repos.tasks.findById(USER_A, keep.id)).not.toBeNull()
      })

      it('no baja completedTotal', async () => {
        await complete(USER_A, '2026-12-10T00:00:00.000Z')
        await complete(USER_A, '2026-12-11T00:00:00.000Z')
        expect(await total()).toBe(2)
        expect(await repos.tasks.purgeCompletedBefore(cutoff)).toHaveLength(2)
        expect(await total()).toBe(2)
      })

      it('purga las de todas las cuentas, cada una con su dueño', async () => {
        const a = await complete(USER_A, '2026-12-10T00:00:00.000Z')
        const b = await complete(USER_B, '2026-12-10T00:00:00.000Z')
        const purged = await repos.tasks.purgeCompletedBefore(cutoff)
        expect(purged.map((p) => `${p.userId}:${p.id}`).sort()).toEqual([`${USER_A}:${a.id}`, `${USER_B}:${b.id}`].sort())
      })

      it('una tarea de Moodle deja su lápida en SU cuenta; una manual no', async () => {
        await complete(USER_A, '2026-12-10T00:00:00.000Z', { source: 'moodle', externalUid: 'uid-moodle-1', linkedToMoodle: true })
        await complete(USER_A, '2026-12-10T00:00:00.000Z', { title: 'Manual' })
        await repos.tasks.purgeCompletedBefore(cutoff)
        expect([...(await repos.tasks.findDismissedUids(USER_A))]).toEqual(['uid-moodle-1'])
        expect((await repos.tasks.findDismissedUids(USER_B)).size).toBe(0)
      })

      it('es idempotente: una segunda pasada no borra nada más', async () => {
        await complete(USER_A, '2026-12-10T00:00:00.000Z')
        expect(await repos.tasks.purgeCompletedBefore(cutoff)).toHaveLength(1)
        expect(await repos.tasks.purgeCompletedBefore(cutoff)).toHaveLength(0)
      })
    })
  })
}
