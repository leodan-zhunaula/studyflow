import { useEffect, useRef } from 'react'
import type { DemoNotification, DemoNotificationKind } from '../demo/notifications'
import { Icon, type IconName } from './Icon'

// =============================================================================
// NotificationCenter — ventana de avisos junto al menú (pantalla 41)
// =============================================================================
// Se abre con la campana del pie del menú. Datos de ejemplo (demo/notifications.ts):
// el contrato todavía no tiene notificaciones. «Solo dentro de StudyFlow» refleja la
// regla de Configuración › Notificaciones (no hay avisos del navegador ni por correo).
// -----------------------------------------------------------------------------

const KIND_ICON: Record<DemoNotificationKind, IconName> = {
  reminder: 'clock',
  sync: 'refresh',
  overdue: 'alertCircle',
  done: 'checkCircle',
}

interface Props {
  notifications: DemoNotification[]
  onMarkAllRead: () => void
  onClose: () => void
  onOpenSettings: () => void
}

export function NotificationCenter({ notifications, onMarkAllRead, onClose, onOpenSettings }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  // Esc cierra y el foco entra en la ventana al abrirse (accesibilidad de teclado).
  useEffect(() => {
    ref.current?.focus()
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const groups: Array<{ id: 'today' | 'earlier'; title: string }> = [
    { id: 'today', title: 'Hoy' },
    { id: 'earlier', title: 'Anteriores' },
  ]

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-label="Notificaciones"
        className="sf-fade-in fixed z-50 bottom-4 left-4 right-4 md:left-[277px] md:right-auto md:w-[390px] max-h-[80vh] flex flex-col rounded-lg border border-border-subtle bg-bg-surface shadow-md outline-none"
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
          <h2 className="text-label-strong text-text-primary">Notificaciones</h2>
          <button type="button" onClick={onMarkAllRead} className="text-label-small text-text-secondary hover:text-accent-text">
            Marcar todo como leído
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {groups.map((group) => {
            const items = notifications.filter((n) => n.group === group.id)
            if (items.length === 0) return null
            return (
              <section key={group.id} aria-label={group.title}>
                <h3 className="px-2 pt-3 pb-1 text-overline uppercase text-text-muted">{group.title}</h3>
                <ul>
                  {items.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 rounded-md px-2 py-2.5 hover:bg-bg-surface-hover">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-text">
                        <Icon name={KIND_ICON[n.kind]} className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-label-strong text-text-primary">{n.title}</p>
                        <p className="text-body-small text-text-secondary">{n.detail}</p>
                      </div>
                      {n.unread && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent-strong" aria-label="Sin leer" />}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
          {notifications.length === 0 && <p className="px-3 py-8 text-center text-body-small text-text-muted">No tienes avisos.</p>}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-3">
          <span className="text-badge text-text-muted">Solo dentro de StudyFlow · datos de ejemplo</span>
          <button type="button" onClick={onOpenSettings} className="flex items-center gap-1.5 text-label-small text-text-secondary hover:text-accent-text">
            <Icon name="settings" />
            Configurar avisos
          </button>
        </div>
      </div>
    </>
  )
}
