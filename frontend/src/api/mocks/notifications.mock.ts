import type { Notification } from '../notifications'

// Ejemplo con la forma EXACTA del contrato § 2.8, para construir la pantalla 41 mientras el
// backend no sirve `GET /notifications` (hito 6).
//
// `reviewCount` son las cosas que Moodle dejó por revisar AHORA MISMO (dato real de
// `MoodleConnection.reviewCount`): así ese aviso no contradice a la pantalla de Revisión.
export function mockNotifications(reviewCount: number): Notification[] {
  const hoy = new Date()
  const hace = (minutos: number) => new Date(hoy.getTime() - minutos * 60_000).toISOString()

  const items: Notification[] = [
    {
      id: 'n1',
      type: 'reminder',
      title: 'Informe de laboratorio de Redes',
      message: 'Entrega hoy a las 23:59',
      taskId: null,
      readAt: null,
      createdAt: hace(10),
    },
    {
      id: 'n3',
      type: 'overdue',
      title: 'Cuestionario 2 — Integrales venció',
      message: 'Venció hace 2 días',
      taskId: null,
      readAt: null,
      createdAt: hace(60 * 6),
    },
    {
      id: 'n4',
      type: 'sync',
      title: 'Moodle sincronizó 24 eventos',
      message: '3 nuevas, 5 actualizadas',
      taskId: null,
      readAt: hace(60 * 20),
      createdAt: hace(60 * 26),
    },
    {
      id: 'n5',
      type: 'reminder',
      title: 'Taller de subredes (VLSM)',
      message: 'Recordatorio de 1 día antes',
      taskId: null,
      readAt: hace(60 * 24),
      createdAt: hace(60 * 28),
    },
  ]

  if (reviewCount > 0) {
    items.unshift({
      id: 'n-review',
      type: 'review',
      title: reviewCount === 1 ? 'Tienes 1 cosa por revisar en Moodle' : `Tienes ${reviewCount} cosas por revisar en Moodle`,
      message: 'Ábrelo en Moodle › Revisión para decidir qué hacer con cada una.',
      taskId: null,
      readAt: null,
      createdAt: hace(2),
    })
  }

  return items
}
