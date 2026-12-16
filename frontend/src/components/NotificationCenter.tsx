import { useEffect, useRef } from 'react'
import type { Notification, NotificationType } from '../api/notifications'
import { PENDING, PENDING_NOTICE } from '../api/pendingBackend'
import { nowDate } from '../utils/date'
import { Icon, type IconName } from './Icon'

// =============================================================================
// NotificationCenter — ventana de avisos junto al menú (pantalla 41)
// =============================================================================
// Recibe los avisos ya cargados (hook useNotifications) con la forma del contrato § 2.8, así
// que no cambia cuando el backend sirva `GET /notifications`: hoy la lista es de ejemplo, pero
// el aviso de «cosas por revisar» sale de tus contadores reales de Moodle.
//
// Los grupos «Hoy» y «Anteriores» se calculan con `createdAt`, no vienen dados.
// -----------------------------------------------------------------------------

const TYPE_ICON: Record<NotificationType, IconName> = {
  reminder: 'clock',
  sync: 'refresh',
  overdue: 'alertCircle',
  review: 'checkCircle',
}

interface Props {
  notifications: Notification[]
  loading: boolean
  error: string
  onMarkAllRead: () => void
  onMarkRead: (id: string) => void
  onClose: () => void
  onOpenSettings: () => void
}

// «hoy 15:58» o «ayer 20:00»; con más días, «12 dic 15:58».
function describeWhen(iso: string, now: Date): string {
  const date = new Date(iso)
  const hora = date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  const dias = Math.floor((new Date(now.toDateString()).getTime() - new Date(date.toDateString()).getTime()) / 86_400_000)
  if (dias === 0) return `hoy ${hora}`
  if (dias === 1) return `ayer ${hora}`
  return `${date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} ${hora}`
}

export function NotificationCenter({ notifications, loading, error, onMarkAllRead, onMarkRead, onClose, onOpenSettings }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // `nowDate()` y no `new Date()`: dibujar debe ser puro (regla react/purity).
  const now = nowDate()
  const esDeHoy = (n: Notification) => new Date(n.createdAt).toDateString() === now.toDateString()

  // Esc cierra y el foco entra en la ventana al abrirse (accesibilidad de teclado).
  useEffect(() => {
    ref.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const grupos: Array<{ id: string; title: string; items: Notification[] }> = [
    { id: 'today', title: 'Hoy', items: notifications.filter(esDeHoy) },
    { id: 'earlier', title: 'Anteriores', items: notifications.filter((n) => !esDeHoy(n)) },
  ]

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label="Notificaciones"
        className="sf-fade-in fixed bottom-4 left-4 right-4 z-50 flex max-h-[80vh] flex-col rounded-lg border border-border-subtle bg-bg-surface shadow-md outline-none md:left-[277px] md:right-auto md:w-[390px]"
      >
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
          <h2 className="text-label-strong text-text-primary">Notificaciones</h2>
          <button type="button" onClick={onMarkAllRead} className="text-label-small text-text-secondary hover:text-accent-text">
            Marcar todo como leído
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {loading && (
            <p role="status" className="px-3 py-8 text-center text-body-small text-text-muted">
              Cargando tus avisos…
            </p>
          )}
          {error && !loading && (
            <p role="alert" className="mx-2 rounded-sm bg-status-danger-soft px-3 py-2 text-body-small text-status-danger-text">
              No se pudieron cargar los avisos: {error}
            </p>
          )}
          {!loading && !error && notifications.length === 0 && (
            <p className="px-3 py-8 text-center text-body-small text-text-muted">No tienes avisos.</p>
          )}

          {!loading &&
            grupos.map((grupo) =>
              grupo.items.length === 0 ? null : (
                <section key={grupo.id} aria-label={grupo.title}>
                  <h3 className="px-2 pb-1 pt-3 text-overline uppercase text-text-muted">{grupo.title}</h3>
                  <ul>
                    {grupo.items.map((n) => (
                      <li key={n.id}>
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="flex w-full items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-bg-surface-hover"
                        >
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                            <Icon name={TYPE_ICON[n.type]} className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-label-strong text-text-primary">{n.title}</span>
                            <span className="block text-body-small text-text-secondary">
                              {n.message} · {describeWhen(n.createdAt, now)}
                            </span>
                          </span>
                          {n.readAt === null && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-strong" aria-label="Sin leer" />}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
            )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-3">
          <span className="text-badge text-text-muted">
            Solo dentro de StudyFlow{PENDING.notifications ? ' · lista de ejemplo' : ''}
          </span>
          <button type="button" onClick={onOpenSettings} className="flex items-center gap-1.5 text-label-small text-text-secondary hover:text-accent-text">
            <Icon name="settings" />
            Configurar avisos
          </button>
        </div>
        {PENDING.notifications && (
          <p className="border-t border-border-subtle px-4 py-2 text-badge text-status-info-text">{PENDING_NOTICE} El número de «por revisar» sí es real.</p>
        )}
      </div>
    </>
  )
}
