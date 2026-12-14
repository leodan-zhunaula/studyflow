// DEMO: avisos ficticios del centro de notificaciones (pantalla 41). El contrato no tiene
// «notificaciones» todavía; la preferencia de recordatorios sí existe en Configuración.
export type DemoNotificationKind = 'reminder' | 'sync' | 'overdue' | 'done'

export interface DemoNotification {
  id: string
  kind: DemoNotificationKind
  title: string
  detail: string
  group: 'today' | 'earlier'
  unread: boolean
}

export const DEMO_NOTIFICATIONS: DemoNotification[] = [
  { id: 'n1', kind: 'reminder', title: 'Informe de laboratorio de Redes', detail: 'Entrega hoy a las 23:59 · hace 10 min', group: 'today', unread: true },
  { id: 'n2', kind: 'sync', title: 'Tienes 7 cosas por revisar en Moodle', detail: '2 ya no están, 1 posible duplicado · 15:58', group: 'today', unread: true },
  { id: 'n3', kind: 'overdue', title: 'Cuestionario 2 — Integrales venció', detail: 'Venció hace 2 días · 08:00', group: 'today', unread: true },
  { id: 'n4', kind: 'done', title: 'Moodle sincronizó 24 eventos', detail: '3 nuevas, 5 actualizadas · ayer 21:10', group: 'earlier', unread: false },
  { id: 'n5', kind: 'reminder', title: 'Taller de subredes (VLSM)', detail: 'Recordatorio de 1 día antes · ayer 20:00', group: 'earlier', unread: false },
]
