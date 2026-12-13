import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'

// =============================================================================
// InfoTooltip — icono «i» con un cuadro explicativo (pantalla 19 de Figma)
// =============================================================================
// Se abre al pasar el ratón, al enfocarlo con el teclado o al pulsarlo (en móvil
// no existe el «hover»). Se cierra con Esc, al salir el foco o el ratón.
// El texto está enlazado con `aria-describedby`, así un lector de pantalla lo lee
// aunque el cuadro esté cerrado a la vista.
// -----------------------------------------------------------------------------

export function InfoTooltip({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <span className="relative inline-flex align-middle" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        className={`inline-flex size-11 items-center justify-center rounded-full md:size-6 ${open ? 'text-accent-text' : 'text-text-muted hover:text-text-primary'}`}
      >
        <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </button>
      {/* Siempre en el DOM (para aria-describedby); solo se oculta a la vista. */}
      <span
        id={id}
        role="tooltip"
        className={`absolute left-1/2 top-full z-30 mt-1 w-64 -translate-x-1/2 rounded-md bg-text-primary p-3 text-left text-body-small text-bg-surface shadow-md ${open ? 'block' : 'hidden'}`}
      >
        <span className="block text-label-small">{title}</span>
        <span className="mt-1 block">{children}</span>
      </span>
    </span>
  )
}
