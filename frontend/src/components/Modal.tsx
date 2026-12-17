import { useEffect, useRef } from 'react'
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
  // «bare»: ventana ancha sin marco de título (la pantalla 26 de Figma). Quien la usa
  // pinta su propia cabecera, con un título `id="modal-title"` y un botón con `data-modal-close`.
  bare?: boolean
  // Ancho del panel: 'default' (520 px, el de Figma) o 'wide' (640 px, ventana de descripción).
  size?: 'default' | 'wide'
}

// Lo que se puede enfocar con el teclado dentro del diálogo.
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({ eyebrow, title, onClose, children, icon, bare = false, size = 'default' }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  // FOCO (teclado y lectores de pantalla). Al abrir, el foco entra en el diálogo (si
  // un campo ya lo pidió con autoFocus se respeta; si no, va al primer control que
  // no sea la X, que en un diálogo de confirmación es «Cancelar»: la opción segura).
  // Tab y Mayús+Tab se quedan DENTRO mientras está abierto, y al cerrar el foco
  // vuelve al elemento que lo abrió.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const opener = document.activeElement as HTMLElement | null
    if (!dialog.contains(document.activeElement)) {
      const controls = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
      ;(controls.find((el) => el.getAttribute('data-modal-close') === null) ?? controls[0])?.focus()
    }

    function trapTab(event: KeyboardEvent) {
      if (event.key !== 'Tab' || !dialog) return
      const controls = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (controls.length === 0) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    dialog.addEventListener('keydown', trapTab)
    return () => {
      dialog.removeEventListener('keydown', trapTab)
      // Devolvemos el foco SOLO si nadie más lo pidió mientras tanto (p. ej. un campo que
      // acaba de aparecer tras la acción del diálogo) y el que lo abrió sigue en pantalla.
      const stillOurs = dialog.contains(document.activeElement) || document.activeElement === document.body
      if (stillOurs && opener?.isConnected) opener.focus()
    }
  }, [])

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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`sf-fade w-full rounded-xl border border-border-subtle bg-bg-surface shadow-md max-h-full overflow-y-auto ${bare ? 'max-w-[880px] p-0' : size === 'wide' ? 'max-w-[640px] p-5' : 'max-w-lg p-5'}`}
      >
        {!bare && (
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
          <button type="button" onClick={onClose} data-modal-close className={iconButtonClass} aria-label="Cerrar (Esc)" title="Cerrar (Esc)">
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        )}
        {children}
      </div>
    </div>
  )
}
