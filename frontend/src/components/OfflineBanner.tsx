// =============================================================================
// components/OfflineBanner.tsx — Aviso «No hay conexión con el servidor»
// =============================================================================
// Pantalla 51 de Figma («Sin conexión»). Sustituye al mensaje técnico que se
// veía antes («Error del servidor (502). ¿Está encendido el backend?") por uno
// que dice qué pasa, qué se sigue viendo y qué hacer.
//
// PROPS (recordatorio): son los «parámetros» de un componente. App decide los
// valores y este componente solo los pinta; no sabe cómo se comprueba la
// conexión. Así se puede probar con cualquier combinación sin un servidor.
// -----------------------------------------------------------------------------

import { secondaryButtonClass } from './ui'

interface OfflineBannerProps {
  // Hora de la última vez que el servidor respondió; null si nunca respondió.
  lastOnlineAt: Date | null
  // true mientras se comprueba la conexión (el botón muestra «Comprobando…»).
  checking: boolean
  onRetry: () => void
}

function formatTime(date: Date): string {
  return date.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
}

export function OfflineBanner({ lastOnlineAt, checking, onRetry }: OfflineBannerProps) {
  const detail = lastOnlineAt
    ? `Mostramos tus tareas de las ${formatTime(lastOnlineAt)}. Hasta que vuelva la conexión no se pueden crear ni editar.`
    : 'Aún no pudimos cargar tus tareas. Comprueba que el servidor esté encendido.'

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md bg-status-danger-soft px-4 py-3">
      <svg className="size-4 shrink-0 text-status-danger-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-label-small text-text-primary">No hay conexión con el servidor</p>
        <p className="text-body-small text-text-secondary">{detail}</p>
      </div>
      <button type="button" onClick={onRetry} disabled={checking} className={secondaryButtonClass}>
        {checking ? 'Comprobando…' : 'Reintentar'}
      </button>
    </div>
  )
}
