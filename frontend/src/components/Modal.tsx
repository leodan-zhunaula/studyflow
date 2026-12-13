import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { iconButtonClass } from './ui'

// =============================================================================
// Modal — ventana superpuesta reutilizable (modal de Figma: radio xl, 520 px)
// =============================================================================
// `children` es una PROP especial: es lo que escribes ENTRE las etiquetas
// <Modal> ... </Modal>. Así el Modal pone el marco (fondo, título, botón de
// cerrar) y quien lo usa decide el contenido (un formulario de tarea, de
// etiqueta...). `ReactNode` es el tipo de "cualquier cosa que React sabe pintar".
// -----------------------------------------------------------------------------

interface ModalProps {
  eyebrow?: string // texto pequeño sobre el título (opcional; Figma lo omite)
  title: string
  onClose: () => void
  children: ReactNode
  // Icono opcional a la izquierda del título (p. ej. el aviso del borrado).
  icon?: ReactNode
}

export function Modal({ eyebrow, title, onClose, children, icon }: ModalProps) {
  // Cerrar con Escape (heurística de Nielsen "control y libertad del usuario":
  // siempre debe haber una salida rápida). useEffect registra el oyente al
  // abrir el modal y la función de limpieza lo quita al cerrarlo; si no lo
  // quitáramos, se acumularían oyentes cada vez que se abre.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-overlay-backdrop"
      // Clic en el fondo oscuro = cerrar. `currentTarget` es el fondo; `target`
      // es donde se hizo clic. Si son distintos, el clic fue DENTRO del panel.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="w-full max-w-lg rounded-xl border border-border-subtle bg-bg-surface p-5 shadow-md max-h-full overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex min-w-0 items-start gap-3">
            {icon}
            <div className="min-w-0">
              {eyebrow && <p className="text-overline uppercase text-accent-text">{eyebrow}</p>}
              <h3 id="modal-title" className="text-modal-title text-text-primary break-words">
                {title}
              </h3>
            </div>
          </div>
          <button type="button" onClick={onClose} className={iconButtonClass} aria-label="Cerrar (Esc)" title="Cerrar (Esc)">
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
