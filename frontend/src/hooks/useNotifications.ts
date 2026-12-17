import { useCallback, useEffect, useState } from 'react'
import { getNotifications, markAllNotificationsRead, markNotificationRead, type Notification } from '../api/notifications'

// =============================================================================
// useNotifications — lista de avisos y cuántos hay sin leer (pantalla 41)
// =============================================================================
// Habla solo con `api/notifications.ts`, así que no le importa si la respuesta viene del
// backend o del ejemplo: el día que el backend sirva `GET /notifications`, este hook no cambia.
//
// `reviewCount` son las cosas por revisar de Moodle: se le pasan al ejemplo para que ese aviso
// muestre el número real. Con el backend de verdad el parámetro se ignora.
// -----------------------------------------------------------------------------

export function useNotifications(reviewCount: number) {
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const result = await getNotifications({ reviewCount })
    if (result.ok) {
      setItems(result.value.items)
      setError('')
    } else {
      setError(result.error.message)
    }
    setLoading(false)
  }, [reviewCount])

  useEffect(() => {
    // Lectura al abrir la app y cada vez que cambia lo que hay por revisar (§ 6.5 del contrato
    // pide además consultar cada pocos minutos; eso llega con el backend real).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const unreadCount = items.filter((n) => n.readAt === null).length

  async function markRead(id: string) {
    // Se pinta como leído al momento (la respuesta solo confirma): el aviso ya se vio.
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)))
    await markNotificationRead(id)
  }

  async function markAllRead() {
    const now = new Date().toISOString()
    setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: now })))
    await markAllNotificationsRead()
  }

  return { items, unreadCount, loading, error, reload: load, markRead, markAllRead }
}
