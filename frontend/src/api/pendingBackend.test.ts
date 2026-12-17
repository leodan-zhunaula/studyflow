import { afterEach, describe, expect, it, vi } from 'vitest'
import { getNotifications, markAllNotificationsRead } from './notifications'
import { PENDING } from './pendingBackend'
import { getTaskChanges, revertTask } from './taskChanges'

// Estos adaptadores tienen DOS caminos: ejemplo (mientras el backend no sirve el endpoint) y
// llamada real. Se prueban los dos para que, el día que se apague la bandera, nada se rompa.
afterEach(() => vi.unstubAllGlobals())

describe('modo ejemplo de notificaciones (hito 6: el backend todavía no sirve el endpoint)', () => {
  it('la bandera de notificaciones sigue encendida y no se hace ninguna petición de red', async () => {
    const fake = vi.fn()
    vi.stubGlobal('fetch', fake)
    expect(PENDING.notifications).toBe(true)
    await getNotifications()
    expect(fake).not.toHaveBeenCalled()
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

  it('marcar todo como leído responde bien en el ejemplo', async () => {
    expect((await markAllNotificationsRead()).ok).toBe(true)
  })
})

describe('integrado con el backend (17 dic): ya no hay modo ejemplo', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  it('las tres banderas integradas están apagadas', () => {
    expect(PENDING.taskChanges).toBe(false)
    expect(PENDING.taskReminders).toBe(false)
    expect(PENDING.completedAutoDelete).toBe(false)
  })

  it('«Mis cambios» pide GET /tasks/:id/changes de verdad', async () => {
    const fake = vi.fn().mockResolvedValue(json([{ id: 'c1', versionId: 'v1', kind: 'mine', field: 'dueTime', moodleValue: '23:59', myValue: '20:00', changedAt: '2026-12-17T10:00:00.000Z' }]))
    vi.stubGlobal('fetch', fake)
    const result = await getTaskChanges('t 1')
    expect(String(fake.mock.calls[0][0])).toMatch(/\/api\/tasks\/t%201\/changes$/)
    expect(result.ok && result.value[0].kind).toBe('mine')
  })

  it('revertir hace POST /tasks/:id/revert SIN cuerpo y devuelve la tarea restaurada', async () => {
    const fake = vi.fn().mockResolvedValue(json({ id: 't1', title: 'Restaurada' }))
    vi.stubGlobal('fetch', fake)
    const result = await revertTask('t1')
    expect(String(fake.mock.calls[0][0])).toMatch(/\/api\/tasks\/t1\/revert$/)
    expect(fake.mock.calls[0][1].method).toBe('POST')
    expect(fake.mock.calls[0][1].body).toBeUndefined()
    expect(result.ok && result.value?.title).toBe('Restaurada')
  })

  it('un 409 al revertir (sin cambios locales) llega como error con el mensaje del servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'No hay cambios que restaurar' }, 409)))
    const result = await revertTask('t1')
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error.message).toMatch(/No hay cambios/)
  })
})
