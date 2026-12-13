import type { ReactNode } from 'react'

// =============================================================================
// RadioCard — opción elegible en forma de tarjeta (Channel option de Figma)
// =============================================================================
// Un <input type="radio"> real dentro de un <label>: el teclado (flechas) y los
// lectores de pantalla funcionan solos. La elegida lleva borde y fondo de acento,
// y además el círculo marcado (no depende solo del color).
// -----------------------------------------------------------------------------
interface RadioCardProps {
  name: string
  checked: boolean
  onChange: () => void
  title: string
  description: string
  icon?: ReactNode
  disabled?: boolean
}

export function RadioCard({ name, checked, onChange, title, description, icon, disabled = false }: RadioCardProps) {
  return (
    <label
      className={`flex items-start gap-2.5 rounded-md border p-4 transition-colors ${checked ? 'border-accent-default bg-accent-soft' : 'border-border-strong'} ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="mt-1 accent-accent-strong" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-label-strong text-text-primary">
          {icon}
          {title}
        </span>
        <span className="mt-0.5 block text-body-small text-text-secondary">{description}</span>
      </span>
    </label>
  )
}

export function CardIcon({ path }: { path: string }) {
  return (
    <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d={path} />
    </svg>
  )
}
