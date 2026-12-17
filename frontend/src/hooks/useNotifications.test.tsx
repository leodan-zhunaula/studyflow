// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Notification } from '../api/notifications'
import { err, ok } from '../utils/result'

vi.mock('../api/notifications', () => ({ getNotifications: vi.fn(), markNotificationRead: vi.fn(async () => ({ ok: true, value: null })), markAllNotificationsRead: vi.fn(async () => ({ ok: true, value: { updated: 2 } })) }))
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '../api/notifications'
import { useNotifications } from './useNotifications'

const n = (id: string, readAt: string | null = null): Notification => ({ id, type: 'reminder', title: id, message: '', taskId: null, readAt, createdAt: '2026-12-16T10:00:00.000Z' })

beforeEach(() => vi.clearAllMocks())

describe('useNotifications', () => {
  it('carga y cuenta las no leídas', async () => {
    vi.mocked(getNotifications).mockResolvedValue(ok({ items: [n('a'), n('b', '2026-12-16T11:00:00.000Z')], unreadCount: 1 }))
    const { result } = renderHook(() => useNotifications(3))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.unreadCount).toBe(1)
    expect(vi.mocked(getNotifications)).toHaveBeenCalledWith({ reviewCount: 3 })
  })

  it('marcar uno como leído baja el contador al momento y avisa a la API', async () => {
    vi.mocked(getNotifications).mockResolvedValue(ok({ items: [n('a'), n('b')], unreadCount: 2 }))
    const { result } = renderHook(() => useNotifications(0))
    await waitFor(() => expect(result.current.unreadCount).toBe(2))
    await act(async () => result.current.markRead('a'))
    expect(result.current.unreadCount).toBe(1)
    expect(vi.mocked(markNotificationRead)).toHaveBeenCalledWith('a')
  })

  it('marcar todo como leído pone el contador a 0', async () => {
    vi.mocked(getNotifications).mockResolvedValue(ok({ items: [n('a'), n('b')], unreadCount: 2 }))
    const { result } = renderHook(() => useNotifications(0))
    await waitFor(() => expect(result.current.unreadCount).toBe(2))
    await act(async () => result.current.markAllRead())
    expect(result.current.unreadCount).toBe(0)
    expect(vi.mocked(markAllNotificationsRead)).toHaveBeenCalled()
  })

  it('un error de carga se informa y deja de cargar', async () => {
    vi.mocked(getNotifications).mockResolvedValue(err({ status: 500, message: 'Falló' }))
    const { result } = renderHook(() => useNotifications(0))
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.error).toBe('Falló')
  })

  it('si cambia lo que hay por revisar, vuelve a pedir los avisos', async () => {
    vi.mocked(getNotifications).mockResolvedValue(ok({ items: [], unreadCount: 0 }))
    const { rerender } = renderHook(({ c }) => useNotifications(c), { initialProps: { c: 1 } })
    await waitFor(() => expect(vi.mocked(getNotifications)).toHaveBeenCalledTimes(1))
    rerender({ c: 4 })
    await waitFor(() => expect(vi.mocked(getNotifications)).toHaveBeenCalledTimes(2))
  })
})
