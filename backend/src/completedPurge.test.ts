// =============================================================================
// completedPurge.test.ts — Caja blanca del borrado a las 24 h (CP-011): caso de uso y temporizador
// =============================================================================
// El caso de uso recibe el reloj (`now`): se prueba con cualquier hora, sin esperar. El temporizador se
// prueba con temporizadores falsos. Memoria y PostgreSQL.
// -----------------------------------------------------------------------------
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOUR_MS, startCompletedPurgeJob, type JobTimers } from './jobs/completedPurge.job.js'
import type { Repositories } from './repositories/index.js'
import { COMPLETED_RETENTION_MS } from './services/completion.rules.js'
import { purgeExpiredCompletedTasks } from './services/completedPurge.service.js'
import { createTestBackends, USER_A, USER_B } from './testing/backends.js'
import type { Task } from './types/index.js'

const NOW = new Date('2026-12-17T12:00:00.000Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()

for (const backend of createTestBackends()) {
  describe.skipIf(!backend.enabled)(`purgeExpiredCompletedTasks (${backend.name})`, () => {
    let repos: Repositories
    beforeAll(backend.beforeAll)
    afterAll(backend.afterAll)
    beforeEach(async () => {
      repos = await backend.fresh()
    })
    const deps = () => ({ tasks: repos.tasks, review: repos.review, taskChanges: repos.taskChanges })
    const make = async (userId: string, over: Partial<Task> = {}) => {
      const t = ago(0)
      return repos.tasks.create(userId, {
        id: randomUUID(), title: 'T', description: '', subjectId: null, priority: 'medium', dueDate: null, dueTime: null, completed: false, source: 'manual', externalUid: null,
        confirmedAt: null, reminders: [60], reminderAt: null, completedAt: null, linkedToMoodle: false, moodleUpdatedAt: null, externalUrl: null, createdAt: t, updatedAt: t, ...over,
      })
    }
    const complete = async (userId: string, completedAt: string, over: Partial<Task> = {}) => {
      const task = await make(userId, over)
      return (await repos.tasks.update(userId, task.id, { completed: true, completedAt }))!
    }

    it('borra la que completó hace más de 24 h y respeta la de hace menos; el borde exacto no caduca', async () => {
      const old = await complete(USER_A, ago(COMPLETED_RETENTION_MS + 1000))
      const exact = await complete(USER_A, ago(COMPLETED_RETENTION_MS))
      const fresh = await complete(USER_A, ago(23 * 3600_000))
      expect(await purgeExpiredCompletedTasks(deps(), NOW)).toEqual({ purged: 1 })
      expect(await repos.tasks.findById(USER_A, old.id)).toBeNull()
      expect(await repos.tasks.findById(USER_A, exact.id)).not.toBeNull()
      expect(await repos.tasks.findById(USER_A, fresh.id)).not.toBeNull()
    })

    it('el reloj inyectado manda: la misma tarea caduca si «pasa» el tiempo', async () => {
      const t = await complete(USER_A, ago(10 * 3600_000)) // completada hace 10 h
      expect(await purgeExpiredCompletedTasks(deps(), NOW)).toEqual({ purged: 0 })
      expect(await purgeExpiredCompletedTasks(deps(), new Date(NOW.getTime() + 15 * 3600_000))).toEqual({ purged: 1 }) // 25 h después
      expect(await repos.tasks.findById(USER_A, t.id)).toBeNull()
    })

    it('desmarcar antes de las 24 h la saca de la cola', async () => {
      const t = await complete(USER_A, ago(23 * 3600_000))
      await repos.tasks.update(USER_A, t.id, { completed: false, completedAt: null })
      expect(await purgeExpiredCompletedTasks(deps(), new Date(NOW.getTime() + 48 * 3600_000))).toEqual({ purged: 0 })
      expect(await repos.tasks.findById(USER_A, t.id)).not.toBeNull()
    })

    it('nunca borra pendientes, aunque sean muy antiguas', async () => {
      const pending = await make(USER_A, { createdAt: ago(400 * 86400_000) })
      expect((await purgeExpiredCompletedTasks(deps(), NOW)).purged).toBe(0)
      expect(await repos.tasks.findById(USER_A, pending.id)).not.toBeNull()
    })

    it('el contador histórico NO baja al purgar', async () => {
      await complete(USER_A, ago(3 * COMPLETED_RETENTION_MS))
      await complete(USER_A, ago(2 * COMPLETED_RETENTION_MS))
      expect(await repos.stats.getCompletedTotal(USER_A)).toBe(2)
      await purgeExpiredCompletedTasks(deps(), NOW)
      expect(await repos.stats.getCompletedTotal(USER_A)).toBe(2)
    })

    it('una de Moodle deja su lápida; sus recordatorios, historial y avisos se van con ella', async () => {
      const m = await complete(USER_A, ago(2 * COMPLETED_RETENTION_MS), { source: 'moodle', externalUid: 'uid-1', linkedToMoodle: true, reminders: [60, 1440] })
      await repos.taskChanges.addVersion(USER_A, m.id, 'mine', [{ field: 'title', moodleValue: 'a', myValue: 'b' }], ago(0), 10)
      await repos.review.create(USER_A, { type: 'missing', taskId: m.id })
      await purgeExpiredCompletedTasks(deps(), NOW)
      expect(await repos.tasks.findById(USER_A, m.id)).toBeNull() // los recordatorios viajaban en la tarea
      expect([...(await repos.tasks.findDismissedUids(USER_A))]).toEqual(['uid-1'])
      expect(await repos.taskChanges.findByTask(USER_A, m.id)).toEqual([])
      expect(await repos.review.findOpenTaskIds(USER_A, 'missing')).toEqual(new Set())
    })

    it('purga las de todas las cuentas, cada una en la suya', async () => {
      await complete(USER_A, ago(2 * COMPLETED_RETENTION_MS))
      await complete(USER_B, ago(2 * COMPLETED_RETENTION_MS))
      const keepB = await complete(USER_B, ago(1000))
      expect((await purgeExpiredCompletedTasks(deps(), NOW)).purged).toBe(2)
      expect(await repos.tasks.findById(USER_B, keepB.id)).not.toBeNull()
    })

    it('es idempotente: una segunda pasada no borra nada', async () => {
      await complete(USER_A, ago(2 * COMPLETED_RETENTION_MS))
      expect((await purgeExpiredCompletedTasks(deps(), NOW)).purged).toBe(1)
      expect((await purgeExpiredCompletedTasks(deps(), NOW)).purged).toBe(0)
    })
  })
}

describe('startCompletedPurgeJob (temporizador, sin esperar de verdad)', () => {
  function fakeTimers() {
    let callback: (() => void) | null = null
    let interval = 0
    let cleared = false
    const timers: JobTimers = {
      setInterval: (cb, ms) => {
        callback = cb
        interval = ms
        return 'handle'
      },
      clearInterval: () => {
        cleared = true
      },
    }
    return { timers, fire: () => callback?.(), get interval() { return interval }, get cleared() { return cleared } }
  }

  it('programa una ejecución cada hora y otra al arrancar', async () => {
    const run = vi.fn(async () => undefined)
    const t = fakeTimers()
    const job = startCompletedPurgeJob({ run, timers: t.timers })
    expect(t.interval).toBe(HOUR_MS)
    await job.tick()
    expect(run).toHaveBeenCalled()
    run.mockClear()
    t.fire()
    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1))
  })

  it('runOnStart:false no ejecuta hasta que dispara el temporizador', async () => {
    const run = vi.fn(async () => undefined)
    startCompletedPurgeJob({ run, timers: fakeTimers().timers, runOnStart: false })
    expect(run).not.toHaveBeenCalled()
  })

  it('no solapa dos pasadas', async () => {
    let release: () => void = () => undefined
    const run = vi.fn(() => new Promise<void>((resolve) => { release = resolve }))
    const job = startCompletedPurgeJob({ run, timers: fakeTimers().timers, runOnStart: false })
    const first = job.tick()
    await job.tick() // la segunda se ignora porque la primera sigue en curso
    expect(run).toHaveBeenCalledTimes(1)
    release()
    await first
    const third = job.tick() // terminada la primera, ya puede ejecutarse otra
    release()
    await third
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('un fallo se registra y el temporizador sigue vivo', async () => {
    const onError = vi.fn()
    const run = vi.fn().mockRejectedValueOnce(new Error('BD caída')).mockResolvedValue(undefined)
    const job = startCompletedPurgeJob({ run, timers: fakeTimers().timers, runOnStart: false, onError })
    await job.tick()
    expect(onError).toHaveBeenCalledTimes(1)
    await job.tick()
    expect(run).toHaveBeenCalledTimes(2)
  })

  it('stop() limpia el temporizador', () => {
    const t = fakeTimers()
    startCompletedPurgeJob({ run: async () => undefined, timers: t.timers, runOnStart: false }).stop()
    expect(t.cleared).toBe(true)
  })
})
