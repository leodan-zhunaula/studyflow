import type { ReactNode } from 'react'
import { PILL_TONE, pillClass } from './ui'

// =============================================================================
// Badge — pastilla de texto corto (estado, materia, prioridad, fecha)
// =============================================================================
// PROPS (las "entradas" del componente):
//   tone      → uno de los tonos del design system: neutral, accent, info,
//               warning, success o danger. Cada uno fija fondo y texto AA.
//   className → clases extra con tokens, p. ej. el color de una materia
//               (getSubjectPillClass) o el de una prioridad. Si lo usas para el
//               color, no pases `tone`.
//   title     → texto de ayuda al pasar el ratón (opcional).
//   children  → lo que va dentro (el texto y, a veces, un punto o un icono).
// Antes cada pantalla repetía estas clases a mano; un solo componente garantiza
// que todas las pastillas midan y se vean igual (Nielsen: consistencia).
// -----------------------------------------------------------------------------

export type BadgeTone = keyof typeof PILL_TONE

interface BadgeProps {
  tone?: BadgeTone
  className?: string
  title?: string
  children: ReactNode
}

export function Badge({ tone, className = '', title, children }: BadgeProps) {
  return (
    <span className={`${pillClass} ${tone ? PILL_TONE[tone] : ''} ${className}`.trim()} title={title}>
      {children}
    </span>
  )
}
