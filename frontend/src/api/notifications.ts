import { request, type ApiResult } from './client'
import { fakeDelay, PENDING } from './pendingBackend'
import { ok } from '../utils/result'
import { mockNotifications } from './mocks/notifications.mock'

// =============================================================================
// api/notifications.ts — centro de notificaciones (contrato § 2.8 y § 3.7)
// =============================================================================
// Pantalla 41. El backend todavía no sirve estos endpoints (hito 6): mientras
// `PENDING.notifications` sea true se responde con un ejemplo de la misma forma. El aviso de
// «cosas por revisar» del ejemplo usa los contadores REALES de Moodle que se le pasan, para
// que ese número no contradiga a la pantalla de Revisión.
// -----------------------------------------------------------------------------

export type NotificationType = 'reminder' | 'overdue' | 'sync' | 'review'

export interface Notification {
  id: string
  type: NotificationType
  title: string
  message: string
  // Para abrir la tarea al tocarla.
  taskId: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationList {
  items: Notification[]
  unreadCount: number
}

// GET /api/notifications[?unread=true] → 200 { items, unreadCount }, más recientes primero.
export function getNotifications(options: { unread?: boolean; reviewCount?: number } = {}): Promise<ApiResult<NotificationList>> {
  if (PENDING.notifications) {
    const items = mockNotifications(options.reviewCount ?? 0).filter((n) => !options.unread || n.readAt === null)
    return fakeDelay(ok({ items, unreadCount: items.filter((n) => n.readAt === null).length }))
  }
  return request<NotificationList>(options.unread ? '/notifications?unread=true' : '/notifications')
}

// PATCH /api/notifications/:id/read → 200 Notification · 404
export function markNotificationRead(id: string): Promise<ApiResult<Notification | null>> {
  if (PENDING.notifications) return fakeDelay(ok(null), 0)
  return request<Notification>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' })
}

// POST /api/notifications/read-all → 200 { updated }
export function markAllNotificationsRead(): Promise<ApiResult<{ updated: number }>> {
  if (PENDING.notifications) return fakeDelay(ok({ updated: 0 }), 0)
  return request<{ updated: number }>('/notifications/read-all', { method: 'POST' })
}
