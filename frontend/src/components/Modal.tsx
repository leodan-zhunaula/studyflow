import { useEffect } from 'react'
import type { ReactNode } from 'react'

// =============================================================================
// Modal — ventana superpuesta reutilizable
// =============================================================================
// `children` es una PROP especial: es lo que escribes ENTRE las etiquetas
// <Modal> ... </Modal>. Así el Modal pone el marco (fondo, título, botón de
// cerrar) y quien lo usa decide el contenido (un formulario de tarea, de
// etiqueta...). `ReactNode` es el tipo de "cualquier cosa que React sabe pintar".
// -----------------------------------------------------------------------------

interface ModalProps {
  eyebrow: string // texto pequeño sobre el título (p. ej. "Nueva tarea")
  title: string
  onClose: () => void
  children: ReactNode
}

export function Modal({ eyebrow, title, onClose, children }: ModalProps) {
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-ink-950/75 backdrop-blur-md"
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
        className="glass-strong w-full max-w-lg rounded-3xl p-6 shadow-2xl shadow-blue-950/60 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="label-mono text-cyan-400">{eyebrow}</p>
            <h3 id="modal-title" className="mt-1 text-xl font-semibold tracking-[-0.02em] text-white">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors"
            aria-label="Cerrar (Esc)"
            title="Cerrar (Esc)"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
