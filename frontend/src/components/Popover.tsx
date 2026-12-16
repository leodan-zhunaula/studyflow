import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'

// =============================================================================
// Popover — panel flotante anclado a un botón (selectores del editor de tarea)
// =============================================================================
// Se dibuja con `position: fixed` (se calcula desde la posición del botón) para que NO
// lo recorte el desplazamiento de la ventana modal. Cierra con clic fuera o con Esc.
// El Esc se atrapa en la fase de CAPTURA y se detiene: así cierra solo el panel y no
// toda la ventana de la tarea (el Modal escucha Esc en la fase normal).
// -----------------------------------------------------------------------------

interface PopoverProps {
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
  // Ancho del panel en px, o 'anchor' para que mida lo mismo que el elemento al que se ancla.
  width?: number | 'anchor'
  // Borde por el que se alinea con el ancla: 'end' (derecha, por defecto) o 'start' (izquierda).
  align?: 'start' | 'end'
  // Ancho mínimo en px (la lista del combobox no baja de 280 px aunque el campo sea estrecho).
  minWidth?: number
  label: string
  children: ReactNode
}

export function Popover({ anchor, onClose, width = 300, align = 'end', minWidth = 0, label, children }: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null)

  // Colocación: alineado a la derecha del botón y, si no cabe debajo, hacia arriba.
  useLayoutEffect(() => {
    const el = anchor.current
    const box = panel.current
    if (!el || !box) return
    const r = el.getBoundingClientRect()
    const h = box.offsetHeight
    const w = Math.max(width === 'anchor' ? r.width : width, minWidth)
    const wanted = align === 'start' ? r.left : r.right - w
    const left = Math.max(8, Math.min(wanted, window.innerWidth - w - 8))
    let top = r.bottom + 4
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4)
    // Es una medición del DOM: no se puede hacer durante el render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPos({ top, left, width: w })
  }, [anchor, width, align, minWidth, children])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
      anchor.current?.focus()
    }
    function onDown(event: MouseEvent) {
      const target = event.target as Node
      if (panel.current?.contains(target) || anchor.current?.contains(target)) return
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('mousedown', onDown)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('mousedown', onDown)
    }
  }, [anchor, onClose])

  // Se dibuja en <body> (portal): los temas especiales ponen `backdrop-filter` en las ventanas, y un
  // elemento con ese filtro se convierte en el «bloque contenedor» de sus hijos `position: fixed`
  // (el selector quedaría recortado y mal colocado dentro de la ventana).
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-label={label}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, width: pos?.width, opacity: pos ? 1 : 0, pointerEvents: pos ? 'auto' : 'none' }}
      className="sf-fade-in fixed z-[60] max-h-[calc(100vh-16px)] overflow-y-auto rounded-lg border border-border-subtle bg-bg-surface shadow-md"
    >
      {children}
    </div>,
    document.body,
  )
}
