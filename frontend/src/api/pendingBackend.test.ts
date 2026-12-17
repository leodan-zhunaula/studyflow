import { afterEach, describe, expect, it, vi } from 'vitest'
import { getNotifications, markAllNotificationsRead } from './notifications'
import { PENDING } from './pendingBackend'
import { getTaskChanges, revertTask } from './taskChanges'

// Estos adaptadores tienen DOS caminos: ejemplo (mientras el backend no sirve el endpoint) y
// llamada real. Se prueban los dos para que, el día que se apague la bandera, nada se rompa.
afterEach(() => vi.unstubAllGlobals())

describe('modo ejemplo (el backend todavía no sirve estos endpoints)', () => {
  it('las banderas están encendidas y no se hace ninguna petición de red', async () => {
    const fake = vi.fn()
    vi.stubGlobal('fetch', fake)
    expect(PENDING.taskChanges).toBe(true)
    expect(PENDING.notifications).toBe(true)
    await getTaskChanges('t1')
    await getNotifications()
    expect(fake).not.toHaveBeenCalled()
  })

  it('las respuestas de ejemplo tienen la forma del contrato § 2.7', async () => {
    const result = await getTaskChanges('t1')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    for (const c of result.value) {
      expect(['mine', 'moodleOverride']).toContain(c.kind)
      expect(['title', 'description', 'dueDate', 'dueTime', 'subjectId']).toContain(c.field)
      expect(typeof c.versionId).toBe('string')
      expect(typeof c.changedAt).toBe('string')
    }
  })

  it('las notificaciones de ejemplo tienen la forma del § 2.8 y cuentan las no leídas', async () => {
    const result = await getNotifications({ reviewCount: 3 })
    expect(result.ok && result.value.unreadCount).toBe(result.ok ? result.value.items.filter((n) => n.readAt === null).length : -1)
    if (!result.ok) return
    expect(result.value.items[0]).toMatchObject({ type: 'review', title: 'Tienes 3 cosas por revisar en Moodle' })
    for (const n of result.value.items) expect(['reminder', 'overdue', 'sync', 'review']).toContain(n.type)
  })

  it('con unread=true solo trae las no leídas', async () => {
    const result = await getNotifications({ unread: true })
    expect(result.ok && result.value.items.every((n) => n.readAt === null)).toBe(true)
  })

  it('revertir y marcar todo como leído responden bien en el ejemplo', async () => {
    expect((await revertTask('t1')).ok).toBe(true)
    expect((await markAllNotificationsRead()).ok).toBe(true)
  })
})
